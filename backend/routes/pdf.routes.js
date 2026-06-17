const express = require('express');
const router = express.Router();
const upload = require('../middleware/upload');
const controller = require('../controllers/pdf.controller');

// Single PDF operations
router.post('/split',    upload.single('pdf'), controller.splitPdf);
router.post('/compress', upload.single('pdf'), controller.compressPdf);
router.post('/rotate',   upload.single('pdf'), controller.rotatePdf);
router.post('/extract',  upload.single('pdf'), controller.extractPages);
router.post('/delete-pages', upload.single('pdf'), controller.deletePages);
router.post('/reorder',  upload.single('pdf'), controller.reorderPages);
router.post('/to-images',upload.single('pdf'), controller.toImages);

// Merge: multiple PDFs
router.post('/merge', upload.array('pdfs', 20), controller.mergePdfs);

// Error handler for multer
router.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'File too large. Maximum size is 50MB.' });
  }
  if (err.message === 'Only PDF files are allowed') {
    return res.status(400).json({ error: 'Only PDF files are accepted.' });
  }
  next(err);
});

module.exports = router;
