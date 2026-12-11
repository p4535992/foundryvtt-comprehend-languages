/**
 * Errors raised by the translation clients and the module API.
 * @module
 */

/** Base class for every failure reported by a translation client. */
export class TranslationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "TranslationError";
  }
}

/** The translation service asked the caller to slow down. */
export class TooManyRequestsError extends TranslationError {
  constructor(message = "Too many requests to the translation service.") {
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

/** The configured authentication key was rejected. */
export class InvalidTokenError extends TranslationError {
  constructor(message = "Your token is invalid. Please check the token of the selected translation provider.") {
    super(message);
    this.name = "InvalidTokenError";
  }
}

/** The configured DeepL glossary does not cover the language pair of the request. */
export class GlossaryError extends TranslationError {
  constructor(message = "The DeepL glossary has no dictionary for the language pair of this translation.") {
    super(message);
    this.name = "GlossaryError";
  }
}

/** No translation provider is enabled in the settings. */
export class NoProviderEnabledError extends TranslationError {
  constructor(message = "No translation provider is enabled. Enable at least one provider in the module settings.") {
    super(message);
    this.name = "NoProviderEnabledError";
  }
}

/** The provider could not be reached, or every configured instance failed. */
export class ProviderUnavailableError extends TranslationError {
  constructor(provider: string, options?: ErrorOptions) {
    super(`The ${provider} translation service is not reachable.`, options);
    this.name = "ProviderUnavailableError";
  }
}

/** The free daily quota of the provider has been exhausted. */
export class DailyLimitError extends TranslationError {
  constructor(message = "The daily quota of the translation service is exhausted.") {
    super(message);
    this.name = "DailyLimitError";
  }
}

/** The caller is not allowed to run the requested translation. */
export class NotAuthorizedError extends TranslationError {
  constructor(message = "Only a Gamemaster can translate a document.") {
    super(message);
    this.name = "NotAuthorizedError";
  }
}

/** The UUID does not name a document the module translates. */
export class UnsupportedDocumentError extends TranslationError {
  constructor(uuid: string) {
    super(`The UUID ${uuid} does not name a journal entry, an item, or an actor.`);
    this.name = "UnsupportedDocumentError";
  }
}
