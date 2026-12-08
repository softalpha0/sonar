/** An error with an HTTP status that the error handler turns into JSON. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = 'error',
  ) {
    super(message);
  }
}

export const badRequest = (message: string) => new HttpError(400, message, 'bad_request');
export const notFound = (message: string) => new HttpError(404, message, 'not_found');
export const unauthorized = (message: string) => new HttpError(401, message, 'unauthorized');
