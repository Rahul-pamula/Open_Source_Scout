export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function errorStatus(error: unknown): number {
  if (error instanceof HttpError) return error.status;
  if (error instanceof Error && error.message.startsWith('Unauthorized')) return 401;
  return 500;
}
