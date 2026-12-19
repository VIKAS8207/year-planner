// Shared HTTP-aware error factory so modules throw consistent status codes.
export const httpError = (message, status = 400) => Object.assign(new Error(message), { status });
