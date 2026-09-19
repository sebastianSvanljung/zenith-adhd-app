// Ambient declarations for things the type checker can't discover on its own.

// Metro turns an imported or required asset into a numeric resource id.
declare module "*.png" {
  const resourceId: number;
  export = resourceId;
}
declare module "*.jpg" {
  const resourceId: number;
  export = resourceId;
}
declare module "*.wav" {
  const resourceId: number;
  export = resourceId;
}
declare module "*.mp3" {
  const resourceId: number;
  export = resourceId;
}

// React Native's runtime provides `global` (like Node); it just isn't in the DOM-flavored lib types.
declare const global: typeof globalThis;

// React Native's global crash handler hook, used by App.js to report uncaught errors.
declare var ErrorUtils: {
  getGlobalHandler(): (error: Error, isFatal?: boolean) => void;
  setGlobalHandler(handler: (error: Error, isFatal?: boolean) => void): void;
};
