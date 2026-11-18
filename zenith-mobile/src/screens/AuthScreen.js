import React, { useState, useRef, useEffect } from "react";
import {
  View, Image, Text, TextInput, TouchableOpacity, ScrollView, Animated,
  StyleSheet, KeyboardAvoidingView, Platform, SafeAreaView,
  ActivityIndicator, AccessibilityInfo,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSignIn, useSignUp } from "@clerk/clerk-expo";
import { useTheme } from "../context/ThemeContext";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { COLORS } from "../constants/colors";
import { AUTH_PANEL } from "../constants/authPanel";
import { FONTS } from "../constants/fonts";
import { describeAuthError } from "../utils/authErrors";
import Arrival from "../components/Arrival";

const CODE_LENGTH = 6;
const LOGO_SIZE   = 44;

// The wrong-field shake: the field jumps left, right, left, right and settles, in
// five quick steps. Small enough to read as "no" without throwing the form around.
const SHAKE_OFFSETS = [-8, 7, -6, 4, 0];
const SHAKE_STEP_MS = 70;

export default function AuthScreen() {
  const { accentColor } = useTheme() || {};
  const buttonColor = accentColor || COLORS.accent;
  const reduceMotion = useReducedMotion();
  const { signIn, setActive: setSignInActive, isLoaded: signInLoaded } = useSignIn();
  const { signUp, setActive: setSignUpActive, isLoaded: signUpLoaded } = useSignUp();

  const [mode,     setMode]     = useState("signup"); // "signin" | "signup" | "verify"
  const [verifyFlow, setVerifyFlow] = useState("signin"); // tracks whether verify came from signin or signup
  const [email,    setEmail]    = useState("");
  const [code,     setCode]     = useState("");
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState(null);
  const [fieldInvalid, setFieldInvalid] = useState(false);

  const shakeOffset = useRef(new Animated.Value(0)).current;

  const clearError = () => {
    setError(null);
    setFieldInvalid(false);
  };

  // A screen reader user cannot see the message appear, so it is read out loud.
  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(error);
  }, [error]);

  // The phone buzzes whether or not motion is reduced: Reduce Motion is a visual
  // setting. Only the sideways movement is skipped.
  const shakeField = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    if (reduceMotion) return;
    Animated.sequence(
      SHAKE_OFFSETS.map(offset => Animated.timing(shakeOffset, {
        toValue: offset, duration: SHAKE_STEP_MS, useNativeDriver: true,
      })),
    ).start();
  };

  const showError = (caughtError, fallbackMessage) => {
    const described = describeAuthError(caughtError, fallbackMessage);
    // Clerk's codes for the cases not recognised yet, so they can be added.
    if (described.unmapped) console.warn("[AuthScreen] unmapped Clerk error code:", described.code || "(none)");
    setError(described.message);
    setFieldInvalid(described.markField);
    if (described.shake) shakeField();
  };

  // ── Sign in with email OTP ────────────────────────────────────────────────
  const handleSignIn = async () => {
    if (!signInLoaded || loading) return;
    setLoading(true);
    clearError();
    try {
      const result = await signIn.create({
        strategy: "email_code",
        identifier: email.trim().toLowerCase(),
      });
      if (result.status === "needs_first_factor") {
        setVerifyFlow("signin");
        setMode("verify");
      }
    } catch (err) {
      showError(err, "Sign in failed. Check your email.");
    } finally {
      setLoading(false);
    }
  };

  // ── Sign up with email OTP ────────────────────────────────────────────────
  const handleSignUp = async () => {
    if (!signUpLoaded || loading) return;
    setLoading(true);
    clearError();
    try {
      await signUp.create({
        emailAddress: email.trim().toLowerCase(),
      });
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      setVerifyFlow("signup");
      setMode("verify");
    } catch (err) {
      showError(err, "Sign up failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  // ── Verify OTP code ───────────────────────────────────────────────────────
  const handleVerify = async () => {
    if (loading) return;
    setLoading(true);
    clearError();
    try {
      if (verifyFlow === "signup") {
        const result = await signUp.attemptEmailAddressVerification({ code });
        if (result.status === "complete") {
          await setSignUpActive({ session: result.createdSessionId });
        }
      } else {
        const result = await signIn.attemptFirstFactor({
          strategy: "email_code",
          code,
        });
        if (result.status === "complete") {
          await setSignInActive({ session: result.createdSessionId });
        }
      }
    } catch (err) {
      showError(err, "Wrong code. Try again.");
    } finally {
      setLoading(false);
    }
  };

  // Pressing the keyboard's Go key does what the button under the field does, with
  // the same guard the button has.
  const submitEmail = () => {
    if (!email.trim()) return;
    if (mode === "signin") handleSignIn();
    else handleSignUp();
  };

  const submitCode = () => {
    if (code.length < CODE_LENGTH) return;
    handleVerify();
  };

  // Going back from the code step returns to the screen the person came from: the
  // one they signed up on, or the one they signed in on. It used to always land on
  // sign in, even after a sign up.
  const goBackToEmail = () => {
    setMode(verifyFlow === "signup" ? "signup" : "signin");
    setCode("");
    clearError();
  };

  const errorRow = (
    <View style={styles.errorRow}>
      {error ? (
        <>
          <Ionicons name="alert-circle" size={16} color={COLORS.dangerText} />
          <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>
        </>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoider}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.panel}>
            <LinearGradient
              colors={[AUTH_PANEL.top, AUTH_PANEL.bottom]}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />

            {/* The app icon is the only place the brand appears on this screen. Screen
                readers hear its name here instead of reading a written wordmark. */}
            <Image
              source={require("../../assets/tamiro-icon-1024.png")}
              style={styles.logo}
              resizeMode="cover"
              testID="auth-logo"
              accessibilityRole="image"
              accessibilityLabel="Tamiro"
            />

            {mode === "verify" ? (
              <>
                <Arrival duration={240}>
                  <View style={styles.headingGroup}>
                    <Text style={styles.title} accessibilityRole="header">Check your email</Text>
                    <Text style={styles.sub}>
                      We sent a 6-digit code to <Text style={styles.subEmail}>{email}</Text>
                    </Text>
                  </View>

                  <Animated.View style={{ transform: [{ translateX: shakeOffset }] }}>
                    <TextInput
                      style={[styles.input, styles.codeInput, fieldInvalid && styles.inputInvalid]}
                      placeholder="000000"
                      placeholderTextColor={AUTH_PANEL.placeholder}
                      value={code}
                      onChangeText={(text) => { setCode(text); clearError(); }}
                      keyboardType="number-pad"
                      maxLength={CODE_LENGTH}
                      autoFocus
                      textContentType="oneTimeCode"
                      autoComplete="sms-otp"
                      returnKeyType="go"
                      onSubmitEditing={submitCode}
                      accessibilityLabel="6-digit code"
                    />
                  </Animated.View>
                </Arrival>

                {errorRow}

                <TouchableOpacity
                  style={[styles.button, { backgroundColor: buttonColor }, loading && styles.buttonDisabled]}
                  onPress={handleVerify}
                  disabled={loading || code.length < CODE_LENGTH}
                  accessibilityRole="button"
                >
                  {loading
                    ? <ActivityIndicator color={COLORS.onAccent} />
                    : <Text style={styles.buttonText}>Confirm →</Text>
                  }
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.textLink}
                  onPress={goBackToEmail}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                >
                  <Text style={styles.textLinkLabel}>Use a different email</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View style={styles.headingGroup}>
                  <Text style={styles.title} accessibilityRole="header">
                    {mode === "signin" ? "Sign in" : "Create account"}
                  </Text>
                </View>

                <Animated.View style={{ transform: [{ translateX: shakeOffset }] }}>
                  <TextInput
                    style={[styles.input, fieldInvalid && styles.inputInvalid]}
                    placeholder="Email"
                    placeholderTextColor={AUTH_PANEL.placeholder}
                    value={email}
                    onChangeText={(text) => { setEmail(text); clearError(); }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="emailAddress"
                    autoComplete="email"
                    returnKeyType="go"
                    onSubmitEditing={submitEmail}
                    accessibilityLabel="Email address"
                  />
                </Animated.View>

                {errorRow}

                <TouchableOpacity
                  style={[styles.button, { backgroundColor: buttonColor }, loading && styles.buttonDisabled]}
                  onPress={mode === "signin" ? handleSignIn : handleSignUp}
                  disabled={loading || !email.trim()}
                  accessibilityRole="button"
                >
                  {loading
                    ? <ActivityIndicator color={COLORS.onAccent} />
                    : <Text style={styles.buttonText}>
                        {mode === "signin" ? "Continue →" : "Create account →"}
                      </Text>
                  }
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.switchButton}
                  onPress={() => {
                    setMode(mode === "signin" ? "signup" : "signin");
                    clearError();
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.switchLabel}>
                    {mode === "signin"
                      ? "No account? Sign up"
                      : "Already have an account? Sign in"}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "transparent",
  },
  keyboardAvoider: {
    flex: 1,
  },
  // flexGrow with centring keeps the card in the middle of whatever height is left,
  // including when the keyboard is up; if the card is taller than that, it scrolls.
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
  },

  panel: {
    marginHorizontal: 16,
    marginVertical: 16,
    maxWidth: 440,
    alignSelf: "center",
    width: "100%",
    borderWidth: 1,
    borderColor: AUTH_PANEL.border,
    borderRadius: 20,
    padding: 20,
    overflow: "hidden",
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: 12,
    marginBottom: 16,
  },
  headingGroup: {
    gap: 8,
    marginBottom: 16,
  },
  title: {
    color: COLORS.text,
    fontSize: 28,
    fontFamily: FONTS.black,
  },
  sub: {
    color: AUTH_PANEL.textSoft,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: FONTS.regular,
  },
  subEmail: {
    fontFamily: FONTS.mono,
    color: COLORS.text,
  },
  input: {
    height: 52,
    backgroundColor: AUTH_PANEL.fieldFill,
    borderWidth: 1,
    borderColor: AUTH_PANEL.fieldBorder,
    borderRadius: 12,
    paddingHorizontal: 16,
    color: COLORS.text,
    fontSize: 16,
    fontFamily: FONTS.regular,
  },
  // The field the person typed into was the problem. The height is fixed, so the
  // thicker border does not move anything around it.
  inputInvalid: {
    borderWidth: 2,
    borderColor: COLORS.dangerText,
  },
  // No letterSpacing on this field, on purpose. React Native on iOS reuses native text
  // field views, and a spaced-out style here carried over into the next text field
  // that picked the view up: the session name bar on the Dashboard, right after
  // signing in, came out widely spaced. The monospaced font already spaces the digits.
  codeInput: {
    fontFamily: FONTS.monoBold,
    fontSize: 30,
    textAlign: "center",
  },
  // Always takes up its height, so an error appearing never pushes the button down.
  errorRow: {
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  error: {
    flex: 1,
    color: COLORS.dangerText,
    fontSize: 13,
    fontFamily: FONTS.semiBold,
  },
  button: {
    height: 54,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: COLORS.onAccent,
    fontFamily: FONTS.bold,
    fontSize: 16,
  },
  switchButton: {
    marginTop: 12,
    minHeight: 48,
    borderWidth: 1,
    borderColor: AUTH_PANEL.fieldBorder,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  switchLabel: {
    color: AUTH_PANEL.textStrong,
    fontSize: 14,
    fontFamily: FONTS.semiBold,
  },
  textLink: {
    marginTop: 12,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  textLinkLabel: {
    color: AUTH_PANEL.textStrong,
    fontSize: 14,
    fontFamily: FONTS.semiBold,
  },
});
