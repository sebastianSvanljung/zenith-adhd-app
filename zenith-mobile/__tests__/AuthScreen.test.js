import React from "react";
import { StyleSheet, AccessibilityInfo } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import AuthScreen from "../src/screens/AuthScreen";
import { COLORS } from "../src/constants/colors";

const mockSignUp = {
  create: jest.fn(),
  prepareEmailAddressVerification: jest.fn(),
  attemptEmailAddressVerification: jest.fn(),
};
const mockSignIn = {
  create: jest.fn(),
  attemptFirstFactor: jest.fn(),
};
const mockSetSignUpActive = jest.fn();
const mockSetSignInActive = jest.fn();

jest.mock("@clerk/clerk-expo", () => ({
  useSignIn: () => ({ signIn: mockSignIn, setActive: mockSetSignInActive, isLoaded: true }),
  useSignUp: () => ({ signUp: mockSignUp, setActive: mockSetSignUpActive, isLoaded: true }),
}));
jest.mock("../src/context/ThemeContext", () => ({ useTheme: () => ({ accentColor: "#22d3ee" }) }));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: () => null }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
// Reduce Motion on: every animation lands at once, so the tests check what the
// screen does (the message, the red field, the buzz) and not how long it takes.
jest.mock("../src/hooks/useReducedMotion", () => ({ useReducedMotion: () => true }));
jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Error: "error" },
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  mockSignUp.create.mockResolvedValue({});
  mockSignUp.prepareEmailAddressVerification.mockResolvedValue({});
  mockSignUp.attemptEmailAddressVerification.mockResolvedValue({ status: "complete", createdSessionId: "session_signup" });
  mockSignIn.create.mockResolvedValue({ status: "needs_first_factor" });
  mockSignIn.attemptFirstFactor.mockResolvedValue({ status: "complete", createdSessionId: "session_signin" });
});

function emailField() {
  return screen.getByLabelText("Email address");
}

function codeField() {
  return screen.getByLabelText("6-digit code");
}

async function typeEmail(address) {
  await fireEvent.changeText(emailField(), address);
}

async function reachCodeStepViaSignUp() {
  await render(<AuthScreen />);
  await typeEmail("  Person@Example.COM ");
  await fireEvent.press(screen.getByText("Create account →"));
  await screen.findByText("Check your email");
}

describe("AuthScreen, entering an email", () => {
  it("starts on the create account screen, with the link to sign in", async () => {
    await render(<AuthScreen />);

    expect(screen.getByText("Create account")).toBeTruthy();
    expect(screen.getByText("Already have an account? Sign in")).toBeTruthy();
  });

  it("switches to sign in and keeps the email that was already typed", async () => {
    await render(<AuthScreen />);
    await typeEmail("person@example.com");

    await fireEvent.press(screen.getByText("Already have an account? Sign in"));

    expect(screen.getByText("Sign in")).toBeTruthy();
    expect(screen.getByText("No account? Sign up")).toBeTruthy();
    expect(emailField().props.value).toBe("person@example.com");
  });

  // The brand appears once on this screen, as the logo, and not again as written
  // text. Screen readers hear it from the logo's label.
  it("shows the app logo at the top of every step, and the name Tamiro nowhere as text", async () => {
    await render(<AuthScreen />);
    expect(screen.getByTestId("auth-logo").props.accessibilityLabel).toBe("Tamiro");
    expect(screen.queryByText(/tamiro/i)).toBeNull();

    await fireEvent.press(screen.getByText("Already have an account? Sign in"));
    expect(screen.getByTestId("auth-logo")).toBeTruthy();
    expect(screen.queryByText(/tamiro/i)).toBeNull();

    await typeEmail("person@example.com");
    await fireEvent.press(screen.getByText("Continue →"));
    await screen.findByText("Check your email");
    expect(screen.getByTestId("auth-logo")).toBeTruthy();
    expect(screen.queryByText(/tamiro/i)).toBeNull();
  });

  it("offers the email to the phone's autofill and shows the Go key", async () => {
    await render(<AuthScreen />);

    expect(emailField().props.textContentType).toBe("emailAddress");
    expect(emailField().props.autoComplete).toBe("email");
    expect(emailField().props.returnKeyType).toBe("go");
  });

  it("creates the account with the trimmed, lower-cased email when the Go key is pressed", async () => {
    await render(<AuthScreen />);
    await typeEmail("  Person@Example.COM ");

    await fireEvent(emailField(), "submitEditing");

    expect(mockSignUp.create).toHaveBeenCalledWith({ emailAddress: "person@example.com" });
  });

  it("does nothing when the Go key is pressed on an empty email", async () => {
    await render(<AuthScreen />);

    await fireEvent(emailField(), "submitEditing");

    expect(mockSignUp.create).not.toHaveBeenCalled();
  });

  it("signs in, not up, when the person is on the sign in screen", async () => {
    await render(<AuthScreen />);
    await fireEvent.press(screen.getByText("Already have an account? Sign in"));
    await typeEmail("Person@Example.COM");

    await fireEvent.press(screen.getByText("Continue →"));

    expect(mockSignIn.create).toHaveBeenCalledWith({ strategy: "email_code", identifier: "person@example.com" });
    expect(mockSignUp.create).not.toHaveBeenCalled();
    expect(await screen.findByText("Check your email")).toBeTruthy();
  });
});

describe("AuthScreen, when Clerk rejects the email", () => {
  it("shows Clerk's own message and keeps the person on the same step", async () => {
    mockSignUp.create.mockRejectedValue({ errors: [{ message: "That email address is taken." }] });
    await render(<AuthScreen />);
    await typeEmail("person@example.com");

    await fireEvent.press(screen.getByText("Create account →"));

    expect(await screen.findByText("That email address is taken.")).toBeTruthy();
    expect(screen.queryByText("Check your email")).toBeNull();
  });

  it("falls back to a plain message when Clerk sends none", async () => {
    mockSignUp.create.mockRejectedValue(new Error("network"));
    await render(<AuthScreen />);
    await typeEmail("person@example.com");

    await fireEvent.press(screen.getByText("Create account →"));

    expect(await screen.findByText("Sign up failed. Try again.")).toBeTruthy();
  });

  it("clears the message as soon as the person edits the email", async () => {
    mockSignUp.create.mockRejectedValue({ errors: [{ message: "That email address is taken." }] });
    await render(<AuthScreen />);
    await typeEmail("person@example.com");
    await fireEvent.press(screen.getByText("Create account →"));
    await screen.findByText("That email address is taken.");

    await typeEmail("someone.else@example.com");

    expect(screen.queryByText("That email address is taken.")).toBeNull();
  });
});

describe("AuthScreen, confirming the emailed code", () => {
  it("asks for the code after sign up and shows the email it was sent to", async () => {
    await reachCodeStepViaSignUp();

    expect(mockSignUp.prepareEmailAddressVerification).toHaveBeenCalledWith({ strategy: "email_code" });
    // The screen shows the email as it was typed (capitals and spaces included);
    // only the value sent to Clerk is trimmed and lower-cased.
    expect(screen.getByText(/We sent a 6-digit code to\s+Person@Example\.COM/)).toBeTruthy();
  });

  it("offers the code to the phone's one-time-code autofill", async () => {
    await reachCodeStepViaSignUp();

    expect(codeField().props.textContentType).toBe("oneTimeCode");
    expect(codeField().props.maxLength).toBe(6);
  });

  // React Native on iOS reuses native text field views. A letter-spaced style on this
  // field carried over into the Dashboard's session name bar right after signing in,
  // so no text field on this screen may set letterSpacing.
  it("puts no letter-spacing on the code field or the email field", async () => {
    await reachCodeStepViaSignUp();

    expect(StyleSheet.flatten(codeField().props.style).letterSpacing).toBeUndefined();

    await fireEvent.press(screen.getByText("Use a different email"));
    const emailStyle = StyleSheet.flatten((await screen.findByLabelText("Email address")).props.style);
    expect(emailStyle.letterSpacing).toBeUndefined();
  });

  it("signs the person in once the sign up code is accepted", async () => {
    await reachCodeStepViaSignUp();
    await fireEvent.changeText(codeField(), "123456");

    await fireEvent.press(screen.getByText("Confirm →"));

    expect(mockSignUp.attemptEmailAddressVerification).toHaveBeenCalledWith({ code: "123456" });
    expect(mockSetSignUpActive).toHaveBeenCalledWith({ session: "session_signup" });
  });

  it("confirms the code with the sign in call, not the sign up one, after signing in", async () => {
    await render(<AuthScreen />);
    await fireEvent.press(screen.getByText("Already have an account? Sign in"));
    await typeEmail("person@example.com");
    await fireEvent.press(screen.getByText("Continue →"));
    await screen.findByText("Check your email");
    await fireEvent.changeText(codeField(), "654321");

    await fireEvent.press(screen.getByText("Confirm →"));

    expect(mockSignIn.attemptFirstFactor).toHaveBeenCalledWith({ strategy: "email_code", code: "654321" });
    expect(mockSignUp.attemptEmailAddressVerification).not.toHaveBeenCalled();
    expect(mockSetSignInActive).toHaveBeenCalledWith({ session: "session_signin" });
  });

  it("does not try a code that is not six digits yet", async () => {
    await reachCodeStepViaSignUp();
    await fireEvent.changeText(codeField(), "123");

    await fireEvent.press(screen.getByText("Confirm →"));
    await fireEvent(codeField(), "submitEditing");

    expect(mockSignUp.attemptEmailAddressVerification).not.toHaveBeenCalled();
  });

  it("tries the code when the Go key is pressed on a full code", async () => {
    await reachCodeStepViaSignUp();
    await fireEvent.changeText(codeField(), "123456");

    await fireEvent(codeField(), "submitEditing");

    expect(mockSignUp.attemptEmailAddressVerification).toHaveBeenCalledWith({ code: "123456" });
  });

  it("shows the wrong-code message and stays on the code step", async () => {
    mockSignUp.attemptEmailAddressVerification.mockRejectedValue({ errors: [{ message: "Incorrect code" }] });
    await reachCodeStepViaSignUp();
    await fireEvent.changeText(codeField(), "000000");

    await fireEvent.press(screen.getByText("Confirm →"));

    expect(await screen.findByText("Incorrect code")).toBeTruthy();
    expect(mockSetSignUpActive).not.toHaveBeenCalled();
  });

  it("lets the person go back and use a different email", async () => {
    await reachCodeStepViaSignUp();

    await fireEvent.press(screen.getByText("Use a different email"));

    expect(await screen.findByLabelText("Email address")).toBeTruthy();
    expect(screen.queryByText("Check your email")).toBeNull();
  });
});

function borderColorOf(field) {
  return StyleSheet.flatten(field.props.style).borderColor;
}

describe("AuthScreen, how it reacts to a mistake", () => {
  it("shakes, buzzes and turns the code field red for a wrong code, saying 'Try again'", async () => {
    mockSignUp.attemptEmailAddressVerification.mockRejectedValue({ errors: [{ code: "form_code_incorrect", message: "Incorrect code" }] });
    await reachCodeStepViaSignUp();
    await fireEvent.changeText(codeField(), "000000");

    await fireEvent.press(screen.getByText("Confirm →"));

    expect(await screen.findByText("Try again")).toBeTruthy();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith("error");
    expect(borderColorOf(codeField())).toBe(COLORS.dangerText);
  });

  it("puts the field back to normal as soon as the person edits it", async () => {
    mockSignUp.attemptEmailAddressVerification.mockRejectedValue({ errors: [{ code: "form_code_incorrect", message: "Incorrect code" }] });
    await reachCodeStepViaSignUp();
    await fireEvent.changeText(codeField(), "000000");
    await fireEvent.press(screen.getByText("Confirm →"));
    await screen.findByText("Try again");

    await fireEvent.changeText(codeField(), "00000");

    expect(screen.queryByText("Try again")).toBeNull();
    expect(borderColorOf(codeField())).not.toBe(COLORS.dangerText);
  });

  it("shakes and turns the email field red for an email Clerk does not know", async () => {
    mockSignIn.create.mockRejectedValue({ errors: [{ code: "form_identifier_not_found", message: "Couldn't find your account." }] });
    await render(<AuthScreen />);
    await fireEvent.press(screen.getByText("Already have an account? Sign in"));
    await typeEmail("nobody@example.com");

    await fireEvent.press(screen.getByText("Continue →"));

    expect(await screen.findByText("Try again")).toBeTruthy();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith("error");
    expect(borderColorOf(emailField())).toBe(COLORS.dangerText);
  });

  it("does not shake or buzz when the email already has an account, and does not blame the field", async () => {
    mockSignUp.create.mockRejectedValue({ errors: [{ code: "form_identifier_exists__email_address", message: "That email address is taken." }] });
    await render(<AuthScreen />);
    await typeEmail("person@example.com");

    await fireEvent.press(screen.getByText("Create account →"));

    expect(await screen.findByText("That email already has an account")).toBeTruthy();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(borderColorOf(emailField())).not.toBe(COLORS.dangerText);
  });

  it("says it cannot connect when offline, with no buzz, no red field, and the button still usable", async () => {
    mockSignUp.create.mockRejectedValue({ code: "network_error", message: "Network request failed" });
    await render(<AuthScreen />);
    await typeEmail("person@example.com");

    await fireEvent.press(screen.getByText("Create account →"));

    expect(await screen.findByText("Can't connect. Check your connection")).toBeTruthy();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(borderColorOf(emailField())).not.toBe(COLORS.dangerText);
    expect(screen.getByText("Create account →")).toBeTruthy();
  });

  it("keeps Clerk's own message for a case it does not know, and logs the code so it can be added", async () => {
    mockSignUp.create.mockRejectedValue({ errors: [{ code: "form_email_address_blocked", message: "That address is blocked." }] });
    await render(<AuthScreen />);
    await typeEmail("person@example.com");

    await fireEvent.press(screen.getByText("Create account →"));

    expect(await screen.findByText("That address is blocked.")).toBeTruthy();
    expect(console.warn).toHaveBeenCalledWith("[AuthScreen] unmapped Clerk error code:", "form_email_address_blocked");
  });

  it("reads the message out loud for a screen reader", async () => {
    mockSignUp.create.mockRejectedValue({ code: "network_error" });
    await render(<AuthScreen />);
    await typeEmail("person@example.com");

    await fireEvent.press(screen.getByText("Create account →"));
    await screen.findByText("Can't connect. Check your connection");

    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith("Can't connect. Check your connection");
  });
});

describe("AuthScreen, going back from the code step", () => {
  it("returns to create account after a sign up", async () => {
    await reachCodeStepViaSignUp();

    await fireEvent.press(screen.getByText("Use a different email"));

    expect(await screen.findByText("Create account")).toBeTruthy();
    expect(screen.queryByText("Sign in")).toBeNull();
  });

  it("returns to sign in after a sign in", async () => {
    await render(<AuthScreen />);
    await fireEvent.press(screen.getByText("Already have an account? Sign in"));
    await typeEmail("person@example.com");
    await fireEvent.press(screen.getByText("Continue →"));
    await screen.findByText("Check your email");

    await fireEvent.press(screen.getByText("Use a different email"));

    expect(await screen.findByText("Sign in")).toBeTruthy();
    expect(screen.queryByText("Create account")).toBeNull();
  });
});
