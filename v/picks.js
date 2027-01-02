// Our own accounts' clips, picked by hand for the web: each one can be followed with the sound off
// (English captions, or no words), because a browser starts a video muted. They play after a
// shared video, and the first one on the page opened with no code at all.
//
// A row is a clip. `pick` and `listed` are share codes two of our accounts made (scripts/web_picks.py), so
// every play counts as a web open of its code (R8): the one way we learn whether people watch on. Nothing is
// kept about who watches. `pick` is what Next plays; `listed` is what the clip's own page opens,
// site/ai-cat-drama/<page>/ (R54), so what's opened there is counted apart: once it's published, never
// rename a page, or the links to it die. scripts/clip_pages.py makes
// those pages from these rows; `clip_pages.py gone --remove` takes out a clip that was taken down.
import { parseCode } from "./link.js";

export const CLIPS = [
  { pick: "gQc1wr2BtD", listed: "jyFIxj9zxU", page: "cat-teacher-static-ball" },  // D-0373
  { pick: "u2Ue1GZ8DZ", listed: "CytpBkxtXS", page: "kitten-at-roll-call" },  // D-0365
  { pick: "cgGJ3b03Rs", listed: "A6sD7LUuvJ", page: "cat-misses-subway-stop" },  // D-0372
  { pick: "ZVI8YZgMAD", listed: "p0LJbjIEtq", page: "backseat-driver-husband" },  // D-0279
  { pick: "6cTl7f2FTB", listed: "TjKIQw3lU3", page: "dinner-with-the-boss" },  // D-0320
  { pick: "11QN52hMQk", listed: "AeVLxHzeav", page: "cat-pours-down-the-stairs" },  // D-0324
  { pick: "8S2oPzkHC4", listed: "EdHhyDRFb0", page: "do-you-love-me-or-li-na" },  // D-0283
  { pick: "IdEAHvDucI", listed: "3Xvp5fzipE", page: "sleeping-cat-in-the-lecture" },  // D-0316
  { pick: "uAhlXW0O6l", listed: "IGfmTn2eq6", page: "husband-tries-the-soup" },  // D-0321
  { pick: "yfNX0LkZKa", listed: "FWwlDeELtn", page: "cat-printer" },  // D-0374
  { pick: "mdRrE05SGL", listed: "cr9lzwboGA", page: "first-date-wrong-hug" },  // D-0309
  { pick: "hMwumYhP9e", listed: "b0pk0uRJVS", page: "two-wives-when-you-are-old" },  // D-0280
  { pick: "L3CbDrWvrH", listed: "D9CPHuA8a3", page: "cat-vacuums-at-midnight" },  // D-0363
  { pick: "KGD3VHKoGP", listed: "pTCiJkkBGH", page: "times-ten" },  // D-0322
  { pick: "j4LHPH7xLj", listed: "zNmsQjTNXr", page: "cat-in-the-drainpipe" },  // D-0319
  { pick: "jqfZTSi0Dd", listed: "Xsm2riLDkz", page: "call-me-honey-again" },  // D-0330
  { pick: "JUUI8cUpLM", listed: "g7wf7KaluN", page: "husband-has-a-secret" },  // D-0334
  { pick: "nBPr8I2uHf", listed: "Wp7bWTEIj8", page: "cats-picking-oranges" },  // D-0260
  { pick: "4CU6ceTiUe", listed: "1aA1KFqRly", page: "cat-loaf-on-the-shelf" },  // D-0376
  { pick: "aNInmQpwqe", listed: "oucNj3Leek", page: "no-to-one-snack" },  // D-0337
  { pick: "RmlGUrSMXH", listed: "HWE5JLea9d", page: "cat-takes-out-the-trash" },  // D-0378
  { pick: "XskKtsHdJ7", listed: "F3EcbsbFGl", page: "forgot-to-thaw-the-meat" },  // D-0338
  { pick: "kvSMMy4Jc3", listed: "qEVkVBUNbs", page: "birthday-cake-in-the-face" },  // D-0310
  { pick: "OphbhpgaAT", listed: "dwuUbYe3sa", page: "start-work-in-december" },  // D-0288
  { pick: "clmd0dR6Va", listed: "AaXLUo4X5a", page: "cat-dad-and-kitten" },  // D-0361
];

export const START = CLIPS[0].pick;
export const PICKS = CLIPS.slice(1).map((c) => c.pick);

/** One name for a clip, whichever of our codes it was opened with. */
export function clipOf(code, clips = CLIPS) {
  return clips.find((c) => c.listed === code)?.pick ?? code;
}

/** The clip's own page, from the site's root, or null for a clip that isn't ours. */
export function pageOf(code, clips = CLIPS) {
  const clip = clips.find((c) => c.pick === code || c.listed === code);
  return clip ? `/ai-cat-drama/${clip.page}/` : null;
}

/** The code the page opens with: the link's, or our first pick where there's no `id` at all. A
 *  link whose code is cut short stays a broken link: nobody meant to send them something else. */
export function firstCode(search, start) {
  return new URLSearchParams(search).has("id") ? parseCode(search) : start;
}

/** The next pick this page hasn't shown, or null when they've all been seen. */
export function nextPick(seen, picks = PICKS) {
  return picks.find((code) => !seen.has(code)) ?? null;
}
