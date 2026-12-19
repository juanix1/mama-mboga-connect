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

  const status = Number(error.statusCode || error.status || 500);
  const safeStatus = status >= 400 && status < 600 ? status : 500;

  if (safeStatus >= 500) {
    console.error(error);
  }

  res.status(safeStatus).json({
    error: {
      code: error.code || 'INTERNAL_SERVER_ERROR',
      message: safeStatus >= 500 ? 'An unexpected server error occurred.' : error.message,
    },
  });
}
