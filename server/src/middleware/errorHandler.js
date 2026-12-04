export function notFoundHandler(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, _next) {
  console.error('[Error]', err);

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ message: messages.join(' '), errors: messages });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid record identifier.' });
  }

  if (err.code === 11000) {
    return res.status(409).json({ message: 'Duplicate record detected.' });
  }

  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    message: err.message || 'Internal server error',
  });
}
