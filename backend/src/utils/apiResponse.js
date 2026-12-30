/**
 * Sends a standardized JSON success response.
 */
export function sendSuccess(res, { statusCode = 200, message = null, data = null, meta = null } = {}) {
  const payload = {
    success: true,
    ...(message ? { message } : {}),
    ...(data !== null ? { data } : {}),
    ...(meta ? { meta } : {}),
  };
  return res.status(statusCode).json(payload);
}

/**
 * Sends a standardized paginated collection response.
 */
export function sendPaginated(res, { data, page, limit, total, message = null }) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return sendSuccess(res, {
    message,
    data,
    meta: {
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    },
  });
}
