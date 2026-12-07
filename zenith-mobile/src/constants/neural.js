import { WINDOW_COLORS } from "./colors";

// Neural Clock windows — mirrors server getNeuralMult() in backend/lib/economy.js.
// The server decides the multiplier when the session starts and stores it on
// the task, so the app only turns that number into a label and color. Keyed by
// the multiplier itself (numeric keys become strings, so 1.0 is looked up as "1").
export const NEURAL_WINDOWS = {
  0.5:  { mult: 0.5,  label: "Red Zone",   color: "#ff4444", isRedzone: true  },
  1.25: { mult: 1.25, label: "Peak",       color: "#22d3ee", isRedzone: false },
  1.5:  { mult: 1.5,  label: "Hyperfocus", color: "#a78bfa", isRedzone: false },
  1:    { mult: 1.0,  label: "Standard",   color: "rgba(255,255,255,0.6)", isRedzone: false },
};

// The three windows as the Neural Clock screen and the tour describe them. Hours are in the 24 hour clock.
export const NEURAL_CLOCK_ROWS = [
  { time: "12AM to 5AM",  name: "Red Zone",   effect: "Half rewards", color: WINDOW_COLORS.redZone,    fromHour: 0,  toHour: 5  },
  { time: "8AM to 11AM",  name: "Peak",       effect: "1.25x XP",     color: WINDOW_COLORS.peak,       fromHour: 8,  toHour: 11 },
  { time: "10PM to 12AM", name: "Hyperfocus", effect: "1.5x XP",      color: WINDOW_COLORS.hyperfocus, fromHour: 22, toHour: 24 },
];

/** The window an hour of the day falls in, or null between windows. */
export function clockRowAt(hour) {
  return NEURAL_CLOCK_ROWS.find(row => hour >= row.fromHour && hour < row.toHour) ?? null;
}

export function getNeuralWindowForMult(mult) {
  return NEURAL_WINDOWS[Number(mult)] ?? NEURAL_WINDOWS[1];
}

// A session started before the server stored the multiplier has none on its
// contract; it falls back to the phone's clock, as the app always used to.
export function getNeuralWindowForContract(contract) {
  if (contract.neural_mult != null) return getNeuralWindowForMult(contract.neural_mult);
  const hour = new Date().getHours();
  if (hour >= 0  && hour < 5)  return NEURAL_WINDOWS[0.5];
  if (hour >= 8  && hour < 11) return NEURAL_WINDOWS[1.25];
  if (hour >= 22)              return NEURAL_WINDOWS[1.5];
  return NEURAL_WINDOWS[1];
}
