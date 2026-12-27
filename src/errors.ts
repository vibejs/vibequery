/** Raised when VibeQuery is used outside a supported setup or with options it cannot apply. */
export class VibeQueryError extends Error {
  override readonly name = 'VibeQueryError';

  /** `code` has its fix in `errors.json`, which `vibejs explain` reads. */
  constructor(code: string, message: string) {
    super(`[${code}] ${message}`);
  }
}
