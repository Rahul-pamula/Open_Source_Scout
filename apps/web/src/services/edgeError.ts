export async function edgeError(error: { message: string; context?: unknown }): Promise<string> {
  try {
    if (error.context instanceof Response) {
      const body = await error.context.clone().json();
      if (typeof body.error === 'string') return body.error;
    }
  } catch {
    /* Fall back to the SDK error. */
  }
  return error.message;
}
