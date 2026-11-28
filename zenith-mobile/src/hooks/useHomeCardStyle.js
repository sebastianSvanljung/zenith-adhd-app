import { useTheme } from "../context/ThemeContext";
import { HOME_SURFACE } from "../constants/layout";
import { popupCardColor } from "../utils/popupCardColor";
import { homeSurface } from "../utils/homeSurface";

/** The background, border and corners every card on Home shares, in the person's theme. */
export function useHomeCardStyle() {
  const { accentColor } = useTheme() || {};

  return {
    backgroundColor: homeSurface(popupCardColor(accentColor)),
    borderColor:     HOME_SURFACE.border,
    borderRadius:    HOME_SURFACE.radius,
  };
}
