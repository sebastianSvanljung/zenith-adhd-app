// Neural Clock windows — mirrors server getNeuralMult() in backend/lib/economy.js.
// The server decides the multiplier when the session starts and stores it on
// the task, so the app only turns that number into a label and color. Keyed by
// the multiplier itself (numeric keys become strings, so 1.0 is looked up as "1").
export const NEURAL_WINDOWS = {
  0.5:  { mult: 0.5,  label: "REDZONE",    color: "#ff4444", isRedzone: true  },
  1.25: { mult: 1.25, label: "PEAK",       color: "#22d3ee", isRedzone: false },
  1.5:  { mult: 1.5,  label: "HYPERFOCUS", color: "#a78bfa", isRedzone: false },
  1:    { mult: 1.0,  label: "STANDARD",   color: "rgba(255,255,255,0.25)", isRedzone: false },
};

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
