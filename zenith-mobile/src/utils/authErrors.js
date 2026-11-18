// Turns what Clerk throws into what the sign-in screen shows and does.
//
// Clerk reports a problem as { errors: [{ code, message }] }, or, when the phone is
// offline, as an error whose own code is "network_error". The screen used to print
// Clerk's raw message every time. Here each case a person can actually hit gets its
// own short wording, and a flag for whether the field they typed was the problem:
//
//   shake      the field moves side to side and the phone buzzes
//   markField  the field gets a red border
//
// A wrong code or an email Clerk cannot use is something the person typed, so the
// field reacts. Being offline or rate limited is not, so nothing about the field
// blames them. Anything this does not recognise keeps Clerk's own message and is
// flagged `unmapped`, so the screen can log its code and we learn the real ones.
//
// Codes confirmed in the installed Clerk packages: form_code_incorrect,
// form_identifier_not_found, form_identifier_exists__* and form_param_format_invalid__*
// (which come with a suffix naming the field, hence the prefix matching),
// network_error. Not confirmable from the packages: the expired-code and rate-limit
// cases, so those are also recognised by an HTTP 429 or the word "expired" in Clerk's
// message, and fall back safely if neither matches.

export const AUTH_MESSAGES = {
  tryAgain:          "Try again",
  codeExpired:       "That code has expired. Go back and request a new one",
  alreadyRegistered: "That email already has an account",
  offline:           "Can't connect. Check your connection",
  rateLimited:       "Too many tries. Wait a minute",
};

const RATE_LIMITED_STATUS = 429;

export function describeAuthError(error, fallbackMessage) {
  const firstError   = error?.errors?.[0];
  const code         = firstError?.code ?? error?.code ?? "";
  const clerkMessage = firstError?.message ?? "";

  if (code === "network_error") {
    return { message: AUTH_MESSAGES.offline, shake: false, markField: false, unmapped: false, code };
  }

  if (error?.status === RATE_LIMITED_STATUS || code === "too_many_requests") {
    return { message: AUTH_MESSAGES.rateLimited, shake: false, markField: false, unmapped: false, code };
  }

  if (code === "form_code_incorrect") {
    return { message: AUTH_MESSAGES.tryAgain, shake: true, markField: true, unmapped: false, code };
  }

  if (code === "verification_expired" || /expired/i.test(clerkMessage)) {
    return { message: AUTH_MESSAGES.codeExpired, shake: false, markField: true, unmapped: false, code };
  }

  if (code.startsWith("form_identifier_exists")) {
    return { message: AUTH_MESSAGES.alreadyRegistered, shake: false, markField: false, unmapped: false, code };
  }

  const isEmailProblem =
    code === "form_identifier_not_found" ||
    code.startsWith("form_param_format_invalid") ||
    code.startsWith("form_param_type_invalid");
  if (isEmailProblem) {
    return { message: AUTH_MESSAGES.tryAgain, shake: true, markField: true, unmapped: false, code };
  }

  return { message: clerkMessage || fallbackMessage, shake: false, markField: false, unmapped: true, code };
}
