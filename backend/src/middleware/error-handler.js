import { ZodError } from 'zod';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    },
  });
}

export function errorHandler(error, _req, res, _next) {
  if (res.headersSent) return;

  if (error instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Please check the submitted information.',
        details: error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
      },
    });
  }

  if (error.code === 11000) {
    return res.status(409).json({ error: { code: 'DUPLICATE_VALUE', message: 'That value is already in use.' } });
  }

  if (error.name === 'CastError') {
    return res.status(400).json({ error: { code: 'INVALID_VALUE', message: 'One or more submitted identifiers are invalid.' } });
  }

  if (error.name === 'ValidationError') {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Some submitted information is invalid.' },
    });
  }

  const status = Number(error.statusCode || error.status || 500);
  const safeStatus = status >= 400 && status < 600 ? status : 500;

  if (safeStatus >= 500) console.error(error);

  return res.status(safeStatus).json({
    error: {
      code: error.code || 'INTERNAL_SERVER_ERROR',
      message: safeStatus >= 500 ? 'An unexpected server error occurred.' : error.message,
    },
  });
}
