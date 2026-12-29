// An error whose message is safe to show to the student.
export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Turn any error into a JSON response. Unexpected errors stay in the server log.
export function sendError(res, error) {
  if (error instanceof AppError) {
    return res.status(error.status).json({ error: error.message });
  }
  console.error(error);
  return res.status(500).json({ error: "Something went wrong on the server. Please try again." });
}
