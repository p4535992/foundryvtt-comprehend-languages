/**
 * Errors raised by the DeepL translation client.
 * @module
 */

/** Base class for every failure reported by the translation client. */
export class TranslationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TranslationError";
  }
}

/** The DeepL API asked the caller to slow down. */
export class TooManyRequestsError extends TranslationError {
  constructor(message = "Too many requests to the DeepL API.") {
    super(message);
    this.name = "TooManyRequestsError";
  }
}

/** The monthly DeepL API quota has been exhausted. */
export class QuotaExceededError extends TranslationError {
  constructor(
    message = "You have exceeded your monthly DeepL API quota. You will be able to continue translating next month. For more information, check your account on the DeepL website.",
  ) {
    super(message);
    this.name = "QuotaExceededError";
  }
}

/** The configured DeepL authentication key was rejected. */
export class InvalidTokenError extends TranslationError {
  constructor(message = "Your token is invalid. Please check your DeepL Token.") {
    super(message);
    this.name = "InvalidTokenError";
  }
}
