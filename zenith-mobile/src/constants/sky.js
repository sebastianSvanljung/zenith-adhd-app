// Star positions, as fractions (0 to 1) of the window rather than pixels, so that on a larger
// iPad screen they spread across the whole sky instead of clustering in an iPhone-sized corner.
// Shared by the live sky behind the app and the launch screen.
export const STARS = Array.from({ length: 80 }, (_, index) => ({
  id:        index,
  xFraction: ((index * 37) % 100) / 100,
  yFraction: ((index * 53) % 90)  / 100 * 0.7,
  size:      1 + ((index * 7) % 3),
  delay:     (index * 0.37) % 4,
}));
