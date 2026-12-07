import { useRef, useState } from "react";
import { LayoutAnimation } from "react-native";
import { getPermissionStatus, requestPermission, chooseApps, getSelectionCounts } from "../services/deepFocus";
import { useReducedMotion } from "./useReducedMotion";

const ROW_RESIZE_MS = 200;

const hasChoice = ({ apps, categories, websites }) => apps + categories + websites > 0;

/**
 * The start form's switch. It begins off for every session, while the chosen apps are
 * remembered. It only stays on once permission is given and something is chosen.
 *
 * problem is null, "refused", "removed" (access taken away later) or "nothingChosen".
 */
export function useDeepFocusSwitch() {
  const reduceMotion = useReducedMotion();
  const [isOn, setOn] = useState(false);
  const [counts, setCounts] = useState(getSelectionCounts);
  const [problem, setProblem] = useState(() =>
    (hasChoice(getSelectionCounts()) && getPermissionStatus() !== "approved" ? "removed" : null));
  // Apple's screens take a while, and a second tap must not open them twice.
  const waiting = useRef(false);

  const resizeSmoothly = () => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.create(ROW_RESIZE_MS, "easeInEaseOut", "opacity"));
  };

  const show = (nextOn, nextProblem) => {
    resizeSmoothly();
    setOn(nextOn);
    setProblem(nextProblem);
  };

  const withApple = async (steps) => {
    if (waiting.current) return;
    waiting.current = true;
    try {
      await steps();
    } catch (pickerError) {
      console.warn("[useDeepFocusSwitch]", pickerError?.message);
    } finally {
      waiting.current = false;
    }
  };

  const turnOn = () => withApple(async () => {
    if (getPermissionStatus() !== "approved" && (await requestPermission()) !== "approved") {
      show(false, hasChoice(counts) ? "removed" : "refused");
      return;
    }
    let chosen = getSelectionCounts();
    if (!hasChoice(chosen)) chosen = await chooseApps();
    setCounts(chosen);
    show(hasChoice(chosen), hasChoice(chosen) ? null : "nothingChosen");
  });

  const changeApps = () => withApple(async () => {
    const chosen = await chooseApps();
    setCounts(chosen);
    if (!hasChoice(chosen)) show(false, "nothingChosen");
  });

  const toggle = (nextOn) => (nextOn ? turnOn() : show(false, null));

  return { isOn, counts, problem, toggle, turnOn, changeApps };
}
