const { AppError } = require('../utils/errors');

function notFound(req, res, next) {
  next(new AppError(404, 'API endpoint not found'));
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = error instanceof AppError ? error.status : [400, 413].includes(error.status) ? error.status : 500;
  if (status >= 500) console.error('Request failed:', error.message);
  const message = error instanceof AppError ? error.message : status >= 500 ? 'Internal server error' : status === 413 ? 'Request body is too large' : 'Invalid request body';
  return res.status(status).json({ error: message });
}

module.exports = { notFound, errorHandler };
