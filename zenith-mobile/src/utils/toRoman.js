const ROMAN_VALUES  = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
const ROMAN_SYMBOLS  = ["M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"];

/**
 * A whole number as a roman numeral: 2 is "II", 14 is "XIV". Prestige counts are
 * shown this way on the skill card, the confirmation sheet and the cinematic.
 *
 * @param {number} number
 * @returns {string}
 */
export function toRoman(number) {
  let result    = "";
  let remaining = number;
  ROMAN_VALUES.forEach((value, index) => {
    while (remaining >= value) { result += ROMAN_SYMBOLS[index]; remaining -= value; }
  });
  return result;
}
