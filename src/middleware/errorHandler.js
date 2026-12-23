const multer = require('multer');

function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'Uploaded image exceeds the maximum allowed size.',
      });
    }
    return res.status(400).json({ success: false, message: err.message });
  }

  const statusCode = err.statusCode || 500;
  const message =
    statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error.'
      : err.message || 'Internal server error.';

  if (statusCode >= 500) {
    console.error('[CivicSense Error]', err);
  }

  return res.status(statusCode).json({
    success: false,
    message,
  });
}

module.exports = errorHandler;
