import { getRankStart } from "../utils/ranks";

// What the rank-up card looks like for each of the 12 ranks, keyed by the level
// the rank starts at (the same keys as the ranks in utils/ranks.ts). Each rank
// keeps everything the one below it has and adds one thing; gold only from 90.
//
//   ordinal        1 to 12, how many pips are lit
//   footprint      the disc's whole size, in points
//   innerRing      a thin ring inside the disc edge
//   outerRim       a ring just outside the disc: null, "white" or "gold"
//   ticks          marks round the disc; every `longTickEvery`th one is longer
//   halo, secondHalo   rings outside the ticks: null, "white" or "gold"
//   rim            the disc's edge: "white" or "light" (a light tint of the accent)
//   sheenStripe    a fixed pale diagonal stripe across the disc
//   bloom          how strong the resting glow behind the disc is, 0 to 1
//   rays           a fan of lines behind the disc: { count, opacity } or null. The count is
//                  9, 17 or 33, so each tier contains the one before and the new rays can
//                  come in without the old ones moving
//   sparkles       four-point stars round the disc: { count, gold }
//   underline      a short gold line under the title
//   corners        gold corner marks on the card
//   pipRing        the ring on the newest pip: "white" or "gold"
//   cardTint       how much of the accent is mixed into the card, 0 to 1
//   frame          "single" | "bright" | "strong" | "double" | "double-corners"
//   topWash        an accent wash over the top of the card
//   titleSize      the rank name's size
const BASE = {
  innerRing: false, outerRim: null, ticks: 0, longTickEvery: 0, halo: null, secondHalo: null,
  rim: "white", sheenStripe: false, bloom: 0, rays: null, sparkles: null,
  underline: false, corners: false, pipRing: "white", frame: "single", topWash: false,
};

export const RANK_LOOK = {
  1:   { ...BASE, ordinal: 1,  footprint: 120, cardTint: 0.12, titleSize: 26 },
  5:   { ...BASE, ordinal: 2,  footprint: 124, cardTint: 0.13, titleSize: 26, innerRing: true, bloom: 0.10 },
  10:  { ...BASE, ordinal: 3,  footprint: 128, cardTint: 0.15, titleSize: 27, innerRing: true, ticks: 12, bloom: 0.14 },
  15:  { ...BASE, ordinal: 4,  footprint: 132, cardTint: 0.17, titleSize: 27, innerRing: true, ticks: 12, outerRim: "white", bloom: 0.18 },
  20:  { ...BASE, ordinal: 5,  footprint: 136, cardTint: 0.19, titleSize: 28, innerRing: true, ticks: 24, outerRim: "white", bloom: 0.22, frame: "bright" },
  30:  { ...BASE, ordinal: 6,  footprint: 140, cardTint: 0.21, titleSize: 28, innerRing: true, ticks: 24, outerRim: "white", halo: "white", bloom: 0.26, frame: "bright" },
  40:  { ...BASE, ordinal: 7,  footprint: 142, cardTint: 0.23, titleSize: 29, innerRing: true, ticks: 24, outerRim: "white", halo: "white", bloom: 0.28, frame: "strong", rim: "light", rays: { count: 9, opacity: 0.08 } },
  50:  { ...BASE, ordinal: 8,  footprint: 144, cardTint: 0.24, titleSize: 30, innerRing: true, ticks: 48, outerRim: "white", halo: "white", bloom: 0.30, frame: "strong", rim: "light", rays: { count: 17, opacity: 0.10 } },
  60:  { ...BASE, ordinal: 9,  footprint: 146, cardTint: 0.26, titleSize: 31, innerRing: true, ticks: 48, outerRim: "white", halo: "white", bloom: 0.32, frame: "strong", rim: "light", rays: { count: 17, opacity: 0.12 }, sheenStripe: true },
  75:  { ...BASE, ordinal: 10, footprint: 148, cardTint: 0.27, titleSize: 32, innerRing: true, ticks: 48, longTickEvery: 4, outerRim: "white", halo: "white", secondHalo: "white", bloom: 0.35, frame: "double", rim: "light", rays: { count: 17, opacity: 0.12 }, sheenStripe: true },
  90:  { ...BASE, ordinal: 11, footprint: 150, cardTint: 0.29, titleSize: 33, innerRing: true, ticks: 48, longTickEvery: 4, outerRim: "gold", halo: "white", secondHalo: "white", bloom: 0.38, frame: "double", rim: "light", rays: { count: 17, opacity: 0.14 }, sheenStripe: true, sparkles: { count: 4, gold: true }, underline: true },
  100: { ...BASE, ordinal: 12, footprint: 152, cardTint: 0.30, titleSize: 34, innerRing: true, ticks: 48, longTickEvery: 4, outerRim: "gold", halo: "white", secondHalo: "gold", bloom: 0.42, frame: "double-corners", rim: "light", rays: { count: 33, opacity: 0.16 }, sheenStripe: true, sparkles: { count: 8, gold: true }, underline: true, corners: true, pipRing: "gold", topWash: true },
};

/**
 * The look for a level: its rank's entry. A level inside a rank (such as 7)
 * wears the look of the rank it is in (Starter).
 *
 * @param {number} level
 */
export function rankLookFor(level) {
  return RANK_LOOK[getRankStart(level)];
}
