// What plays after a shared video, and on the page opened with no code at all. Our own accounts'
// clips only, picked by hand: each one can be followed with the sound off (English captions, or no
// words), because a browser starts a video muted.
//
// Each is a share code one of our accounts made (scripts/web_picks.py), so every play counts as a
// web open of that code (R8): the one way we learn whether people watch on. Nothing is kept about
// who watches. A clip taken down answers like any dead link, and is skipped.
import { parseCode } from "./link.js";

export const START = "gQc1wr2BtD";  // D-0373
export const PICKS = [
  "u2Ue1GZ8DZ",  // D-0365
  "cgGJ3b03Rs",  // D-0372
  "ZVI8YZgMAD",  // D-0279
  "6cTl7f2FTB",  // D-0320
  "11QN52hMQk",  // D-0324
  "8S2oPzkHC4",  // D-0283
  "IdEAHvDucI",  // D-0316
  "uAhlXW0O6l",  // D-0321
  "yfNX0LkZKa",  // D-0374
  "mdRrE05SGL",  // D-0309
  "hMwumYhP9e",  // D-0280
  "L3CbDrWvrH",  // D-0363
  "KGD3VHKoGP",  // D-0322
  "j4LHPH7xLj",  // D-0319
  "jqfZTSi0Dd",  // D-0330
  "JUUI8cUpLM",  // D-0334
  "nBPr8I2uHf",  // D-0260
  "4CU6ceTiUe",  // D-0376
  "aNInmQpwqe",  // D-0337
  "RmlGUrSMXH",  // D-0378
  "XskKtsHdJ7",  // D-0338
  "kvSMMy4Jc3",  // D-0310
  "OphbhpgaAT",  // D-0288
  "clmd0dR6Va",  // D-0361
];

// The same clips under other codes, for the page that lists them (site/ai-cat-drama/): what's opened from
// there is counted apart, and Next doesn't bring round a clip that someone came in on.
export const LISTED = {
  "jyFIxj9zxU": "gQc1wr2BtD",
  "CytpBkxtXS": "u2Ue1GZ8DZ",
  "A6sD7LUuvJ": "cgGJ3b03Rs",
  "p0LJbjIEtq": "ZVI8YZgMAD",
  "TjKIQw3lU3": "6cTl7f2FTB",
  "AeVLxHzeav": "11QN52hMQk",
  "EdHhyDRFb0": "8S2oPzkHC4",
  "3Xvp5fzipE": "IdEAHvDucI",
  "IGfmTn2eq6": "uAhlXW0O6l",
  "FWwlDeELtn": "yfNX0LkZKa",
  "cr9lzwboGA": "mdRrE05SGL",
  "b0pk0uRJVS": "hMwumYhP9e",
  "D9CPHuA8a3": "L3CbDrWvrH",
  "pTCiJkkBGH": "KGD3VHKoGP",
  "zNmsQjTNXr": "j4LHPH7xLj",
  "Xsm2riLDkz": "jqfZTSi0Dd",
  "g7wf7KaluN": "JUUI8cUpLM",
  "Wp7bWTEIj8": "nBPr8I2uHf",
  "1aA1KFqRly": "4CU6ceTiUe",
  "oucNj3Leek": "aNInmQpwqe",
  "HWE5JLea9d": "RmlGUrSMXH",
  "F3EcbsbFGl": "XskKtsHdJ7",
  "qEVkVBUNbs": "kvSMMy4Jc3",
  "dwuUbYe3sa": "OphbhpgaAT",
  "AaXLUo4X5a": "clmd0dR6Va",
};

/** One name for a clip, whichever of our codes it was opened with. */
export function clipOf(code, listed = LISTED) {
  return Object.prototype.hasOwnProperty.call(listed, code) ? listed[code] : code;  // hasOwn: not before Safari 15.4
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
