/**
 * The readable part of whatever was thrown. Anything can be thrown in JavaScript, not only
 * Error objects, so a caught value is `unknown` until it has been checked.
 */
export function describeError(thrown: unknown): string {
  return thrown instanceof Error ? thrown.message : String(thrown);
}
