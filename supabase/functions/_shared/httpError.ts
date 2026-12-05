export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function errorStatus(error: unknown): number {
  if (error instanceof HttpError) return error.status;
  if (error instanceof Error && error.message.startsWith("Unauthorized")) {
    return 401;
  }
  if (error instanceof Error && error.message.startsWith("400:")) return 400;
  if (error instanceof SyntaxError) return 400;
  return 500;
}
