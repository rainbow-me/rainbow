export class AuthenticationCancelledError extends Error {
  constructor() {
    super('Authentication was cancelled.');
  }
}
