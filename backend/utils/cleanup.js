const fs = require('fs');
const path = require('path');

/**
 * Delete a file after sending the response
 * @param {string|string[]} filePaths - path(s) to delete
 * @param {number} delay - ms delay before deletion (default 5s)
 */
const scheduleCleanup = (filePaths, delay = 5000) => {
  const paths = Array.isArray(filePaths) ? filePaths : [filePaths];
  setTimeout(() => {
    paths.forEach((fp) => {
      if (fp && fs.existsSync(fp)) {
        try {
          fs.unlinkSync(fp);
        } catch (err) {
          console.warn(`Cleanup failed for ${fp}:`, err.message);
        }
      }
    });
  }, delay);
};

/**
 * Clean entire uploads folder of files older than maxAge ms
 * @param {number} maxAge - max age in ms (default 30 min)
 */
const cleanOldFiles = (maxAge = 30 * 60 * 1000) => {
  const uploadsDir = path.join(__dirname, '..', 'uploads');
  if (!fs.existsSync(uploadsDir)) return;
  const now = Date.now();
  fs.readdirSync(uploadsDir).forEach((file) => {
    const fp = path.join(uploadsDir, file);
    try {
      const stat = fs.statSync(fp);
      if (now - stat.mtimeMs > maxAge) {
        fs.unlinkSync(fp);
      }
    } catch (e) {}
  });
};

// Run cleanup every 15 minutes
setInterval(cleanOldFiles, 15 * 60 * 1000);

module.exports = { scheduleCleanup, cleanOldFiles };
