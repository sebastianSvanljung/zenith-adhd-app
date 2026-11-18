import { describeAuthError, AUTH_MESSAGES } from "../src/utils/authErrors";

function clerkError(code, message = "Clerk's own words") {
  return { errors: [{ code, message }] };
}

describe("describeAuthError, what the person typed was wrong", () => {
  it("says 'Try again' and shakes the field for a wrong code", () => {
    const described = describeAuthError(clerkError("form_code_incorrect"), "fallback");

    expect(described).toMatchObject({ message: AUTH_MESSAGES.tryAgain, shake: true, markField: true, unmapped: false });
  });

  it("says 'Try again' and shakes the field for an email Clerk does not know", () => {
    const described = describeAuthError(clerkError("form_identifier_not_found"), "fallback");

    expect(described).toMatchObject({ message: AUTH_MESSAGES.tryAgain, shake: true, markField: true });
  });

  it.each([
    "form_param_format_invalid",
    "form_param_format_invalid__email_address",
    "form_param_type_invalid__email_address",
  ])("treats the badly formed email code %s as the field's fault", (code) => {
    const described = describeAuthError(clerkError(code), "fallback");

    expect(described).toMatchObject({ message: AUTH_MESSAGES.tryAgain, shake: true, markField: true });
  });
});

describe("describeAuthError, the person did nothing wrong", () => {
  it("names a taken email without blaming the field, and without a shake", () => {
    const described = describeAuthError(clerkError("form_identifier_exists__email_address"), "fallback");

    expect(described).toMatchObject({ message: AUTH_MESSAGES.alreadyRegistered, shake: false, markField: false });
  });

  it("tells someone they are offline, with no shake and no red field", () => {
    const described = describeAuthError({ code: "network_error", message: "Network request failed" }, "fallback");

    expect(described).toMatchObject({ message: AUTH_MESSAGES.offline, shake: false, markField: false, unmapped: false });
  });

  it("tells someone to wait when Clerk answers 429, whatever its code says", () => {
    const described = describeAuthError({ status: 429, errors: [{ code: "anything", message: "Slow down" }] }, "fallback");

    expect(described).toMatchObject({ message: AUTH_MESSAGES.rateLimited, shake: false, markField: false });
  });

  it("recognises the rate limit by its code too", () => {
    const described = describeAuthError(clerkError("too_many_requests"), "fallback");

    expect(described.message).toBe(AUTH_MESSAGES.rateLimited);
  });
});

describe("describeAuthError, an expired code", () => {
  it("is recognised by its code, marks the field but does not shake it", () => {
    const described = describeAuthError(clerkError("verification_expired"), "fallback");

    expect(described).toMatchObject({ message: AUTH_MESSAGES.codeExpired, shake: false, markField: true });
  });

  it("is recognised by the word 'expired' in Clerk's message when the code is not the one expected", () => {
    const described = describeAuthError(clerkError("some_other_code", "This code has expired."), "fallback");

    expect(described.message).toBe(AUTH_MESSAGES.codeExpired);
  });

  it("tells the person how to get a new code, which is to go back, since there is no resend button yet", () => {
    expect(AUTH_MESSAGES.codeExpired).toMatch(/go back/i);
  });
});

describe("describeAuthError, anything it does not recognise", () => {
  it("keeps Clerk's own message so nothing is lost, and flags it so the code gets logged", () => {
    const described = describeAuthError(clerkError("form_email_address_blocked", "That address is blocked."), "fallback");

    expect(described).toMatchObject({
      message: "That address is blocked.", shake: false, markField: false, unmapped: true, code: "form_email_address_blocked",
    });
  });

  it("falls back to the screen's own sentence when there is no message at all", () => {
    const described = describeAuthError(new Error("boom"), "Sign up failed. Try again.");

    expect(described).toMatchObject({ message: "Sign up failed. Try again.", unmapped: true });
  });

  it("copes with nothing being thrown at all", () => {
    expect(describeAuthError(undefined, "fallback").message).toBe("fallback");
  });
});
