class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function errorHandler(err, req, res, _next) {
  // Postgres exclusion / unique constraint mappings
  if (err.code === '23P01') {
    return res.status(409).json({ error: 'Time slot overlaps an existing booking' });
  }
  if (err.code === '23505') {
    return res.status(409).json({ error: 'Record already exists' });
  }
  if (err.code === '23503') {
    return res.status(400).json({ error: 'Referenced record not found' });
  }

  const status = err.status || 500;
  const message = status >= 500 ? 'Internal server error' : err.message;
  if (status >= 500 && process.env.NODE_ENV !== 'test') {
    console.error(err);
  }
  return res.status(status).json({ error: message });
}

module.exports = { AppError, errorHandler };

