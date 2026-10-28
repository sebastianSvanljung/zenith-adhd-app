// Real redirect target for the "react-native-view-shot" path mapping in
// tsconfig.json — see that entry for why an ambient `declare module` alone
// isn't enough (the package resolves to a real file, so TS prefers that over
// an ambient shadow; path mapping redirects resolution itself instead).
export function captureRef(view: unknown, options?: unknown): Promise<string>;
