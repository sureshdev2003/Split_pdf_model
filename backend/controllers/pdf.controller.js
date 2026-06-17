const fs = require('fs');
const path = require('path');
const { PDFDocument, degrees } = require('pdf-lib');
const archiver = require('archiver');
const { v4: uuidv4 } = require('uuid');
const { scheduleCleanup } = require('../utils/cleanup');

const uploadsDir = path.join(__dirname, '..', 'uploads');

// ──────────────────────────────────────────
// Helper: parse page ranges like "1-3,5,7-9"
// Returns 0-indexed page numbers
// ──────────────────────────────────────────
function parsePageRanges(rangeStr, totalPages) {
  const result = new Set();
  const parts = rangeStr.split(',').map((s) => s.trim());
  for (const part of parts) {
    if (part.includes('-')) {
      const [start, end] = part.split('-').map(Number);
      for (let i = start; i <= end; i++) {
        if (i >= 1 && i <= totalPages) result.add(i - 1);
      }
    } else {
      const n = Number(part);
      if (n >= 1 && n <= totalPages) result.add(n - 1);
    }
  }
  return [...result].sort((a, b) => a - b);
}

// ──────────────────────────────────────────
// Helper: send ZIP of multiple files
// ──────────────────────────────────────────
function sendZip(res, files, zipName, cleanup) {
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);

  const archive = archiver('zip', { zlib: { level: 9 } });
  archive.on('error', (err) => {
    console.error('Archiver error:', err);
    res.status(500).json({ error: 'Failed to create ZIP' });
  });
  archive.pipe(res);
  files.forEach(({ data, name }) => archive.append(data, { name }));
  archive.finalize().then(() => {
    scheduleCleanup(cleanup, 8000);
  });
}

// ──────────────────────────────────────────
// 1. SPLIT
// ──────────────────────────────────────────
exports.splitPdf = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No PDF file uploaded' });

  const { ranges } = req.body;
  if (!ranges) return res.status(400).json({ error: 'Page ranges are required (e.g. 1-5,6-10)' });

  try {
    const srcBytes = fs.readFileSync(req.file.path);
    const srcDoc = await PDFDocument.load(srcBytes);
    const totalPages = srcDoc.getPageCount();

    const rangeList = ranges.split(';').map((r) => r.trim()).filter(Boolean);
    if (!rangeList.length) return res.status(400).json({ error: 'Invalid range format' });

    const outputFiles = [];

    for (let i = 0; i < rangeList.length; i++) {
      const pageIndices = parsePageRanges(rangeList[i], totalPages);
      if (!pageIndices.length) continue;

      const newDoc = await PDFDocument.create();
      const copiedPages = await newDoc.copyPages(srcDoc, pageIndices);
      copiedPages.forEach((p) => newDoc.addPage(p));

      const pdfBytes = await newDoc.save();
      outputFiles.push({
        data: Buffer.from(pdfBytes),
        name: `split_part${i + 1}_pages${rangeList[i].replace(/[^0-9\-,]/g, '')}.pdf`,
      });
    }

    if (!outputFiles.length) {
      return res.status(400).json({ error: 'No valid pages found in specified ranges' });
    }

    if (outputFiles.length === 1) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${outputFiles[0].name}"`);
      res.send(outputFiles[0].data);
      scheduleCleanup([req.file.path]);
    } else {
      sendZip(res, outputFiles, 'split_pdfs.zip', [req.file.path]);
    }
  } catch (err) {
    scheduleCleanup([req.file.path]);
    console.error('Split error:', err);
    res.status(500).json({ error: 'Failed to split PDF: ' + err.message });
  }
};

// ──────────────────────────────────────────
// 2. MERGE
// ──────────────────────────────────────────
exports.mergePdfs = async (req, res) => {
  if (!req.files || req.files.length < 2) {
    return res.status(400).json({ error: 'At least 2 PDF files are required' });
  }

  // Support custom order
  let order = null;
  if (req.body.order) {
    try { order = JSON.parse(req.body.order); } catch (e) {}
  }

  const filePaths = req.files.map((f) => f.path);

  try {
    const mergedDoc = await PDFDocument.create();
    const orderedPaths = order ? order.map((i) => filePaths[i]).filter(Boolean) : filePaths;

    for (const fp of orderedPaths) {
      const bytes = fs.readFileSync(fp);
      const doc = await PDFDocument.load(bytes);
      const pages = await mergedDoc.copyPages(doc, doc.getPageIndices());
      pages.forEach((p) => mergedDoc.addPage(p));
    }

    const pdfBytes = await mergedDoc.save();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="merged.pdf"');
    res.send(Buffer.from(pdfBytes));
    scheduleCleanup(filePaths);
  } catch (err) {
    scheduleCleanup(filePaths);
    console.error('Merge error:', err);
    res.status(500).json({ error: 'Failed to merge PDFs: ' + err.message });
  }
};

// ──────────────────────────────────────────
// 3. COMPRESS (reduce size via re-save)
// ──────────────────────────────────────────
exports.compressPdf = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No PDF file uploaded' });

  try {
    const bytes = fs.readFileSync(req.file.path);
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    const compressed = await doc.save({ useObjectStreams: true });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="compressed.pdf"');
    res.send(Buffer.from(compressed));
    scheduleCleanup([req.file.path]);
  } catch (err) {
    scheduleCleanup([req.file.path]);
    console.error('Compress error:', err);
    res.status(500).json({ error: 'Failed to compress PDF: ' + err.message });
  }
};

// ──────────────────────────────────────────
// 4. ROTATE
// ──────────────────────────────────────────
exports.rotatePdf = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No PDF file uploaded' });

  const angle = parseInt(req.body.angle) || 90;
  const pageRange = req.body.pages || 'all';

  try {
    const bytes = fs.readFileSync(req.file.path);
    const doc = await PDFDocument.load(bytes);
    const total = doc.getPageCount();

    let pageIndices;
    if (pageRange === 'all') {
      pageIndices = [...Array(total).keys()];
    } else {
      pageIndices = parsePageRanges(pageRange, total);
    }

    pageIndices.forEach((i) => {
      const page = doc.getPage(i);
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + angle) % 360));
    });

    const out = await doc.save();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="rotated.pdf"');
    res.send(Buffer.from(out));
    scheduleCleanup([req.file.path]);
  } catch (err) {
    scheduleCleanup([req.file.path]);
    console.error('Rotate error:', err);
    res.status(500).json({ error: 'Failed to rotate PDF: ' + err.message });
  }
};

// ──────────────────────────────────────────
// 5. EXTRACT PAGES
// ──────────────────────────────────────────
exports.extractPages = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No PDF file uploaded' });

  const { pages } = req.body;
  if (!pages) return res.status(400).json({ error: 'Pages parameter required (e.g. 1,3,5-8)' });

  try {
    const bytes = fs.readFileSync(req.file.path);
    const src = await PDFDocument.load(bytes);
    const total = src.getPageCount();
    const indices = parsePageRanges(pages, total);

    if (!indices.length) return res.status(400).json({ error: 'No valid pages specified' });

    const newDoc = await PDFDocument.create();
    const copied = await newDoc.copyPages(src, indices);
    copied.forEach((p) => newDoc.addPage(p));

    const out = await newDoc.save();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="extracted.pdf"');
    res.send(Buffer.from(out));
    scheduleCleanup([req.file.path]);
  } catch (err) {
    scheduleCleanup([req.file.path]);
    console.error('Extract error:', err);
    res.status(500).json({ error: 'Failed to extract pages: ' + err.message });
  }
};

// ──────────────────────────────────────────
// 6. DELETE PAGES
// ──────────────────────────────────────────
exports.deletePages = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No PDF file uploaded' });

  const { pages } = req.body;
  if (!pages) return res.status(400).json({ error: 'Pages to delete required' });

  try {
    const bytes = fs.readFileSync(req.file.path);
    const src = await PDFDocument.load(bytes);
    const total = src.getPageCount();
    const toDelete = new Set(parsePageRanges(pages, total));

    const keepIndices = [...Array(total).keys()].filter((i) => !toDelete.has(i));
    if (!keepIndices.length) return res.status(400).json({ error: 'Cannot delete all pages' });

    const newDoc = await PDFDocument.create();
    const copied = await newDoc.copyPages(src, keepIndices);
    copied.forEach((p) => newDoc.addPage(p));

    const out = await newDoc.save();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="pages_deleted.pdf"');
    res.send(Buffer.from(out));
    scheduleCleanup([req.file.path]);
  } catch (err) {
    scheduleCleanup([req.file.path]);
    console.error('Delete pages error:', err);
    res.status(500).json({ error: 'Failed to delete pages: ' + err.message });
  }
};

// ──────────────────────────────────────────
// 7. REORDER PAGES
// ──────────────────────────────────────────
exports.reorderPages = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No PDF file uploaded' });

  let order;
  try {
    order = JSON.parse(req.body.order);
  } catch (e) {
    return res.status(400).json({ error: 'order must be a JSON array of 1-based page numbers' });
  }

  try {
    const bytes = fs.readFileSync(req.file.path);
    const src = await PDFDocument.load(bytes);
    const total = src.getPageCount();
    const indices = order.map((n) => n - 1).filter((i) => i >= 0 && i < total);

    const newDoc = await PDFDocument.create();
    const copied = await newDoc.copyPages(src, indices);
    copied.forEach((p) => newDoc.addPage(p));

    const out = await newDoc.save();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="reordered.pdf"');
    res.send(Buffer.from(out));
    scheduleCleanup([req.file.path]);
  } catch (err) {
    scheduleCleanup([req.file.path]);
    console.error('Reorder error:', err);
    res.status(500).json({ error: 'Failed to reorder pages: ' + err.message });
  }
};

// ──────────────────────────────────────────
// 8. PDF TO IMAGES (using pdf-lib metadata + canvas placeholder)
//    We render each page description; client uses pdfjs for actual rendering.
//    Server returns page count info + PDF bytes for client-side rendering.
// ──────────────────────────────────────────
exports.toImages = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No PDF file uploaded' });

  try {
    const bytes = fs.readFileSync(req.file.path);
    const doc = await PDFDocument.load(bytes);
    const totalPages = doc.getPageCount();

    // Return the original PDF bytes so the client renders it with pdfjs
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="for_image_export.pdf"');
    res.setHeader('X-Total-Pages', totalPages);
    res.send(bytes);
    scheduleCleanup([req.file.path]);
  } catch (err) {
    scheduleCleanup([req.file.path]);
    console.error('To images error:', err);
    res.status(500).json({ error: 'Failed to process PDF: ' + err.message });
  }
};
