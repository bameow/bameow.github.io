// The web player's small pure rules: reading the code from the address, the link to send
// on, the poster, and where "Get the app" goes. No DOM; link.test.js tests them.

const CODE = /^[A-Za-z0-9]{10}$/;  // as private.shares' check constraint

/** The share code in `?id=`, or null if there isn't one of the right shape. */
export function parseCode(search) {
  const id = new URLSearchParams(search).get("id");
  return id !== null && CODE.test(id) ? id : null;
}

/** The link to send on: this page with the code alone, nothing else from the address. */
export function shareLink(origin, pathname, code) {
  if (!CODE.test(code)) throw new Error("not a share code");
  return `${origin}${pathname}?id=${code}`;
}

/** The video's thumbnail, under the same signed directory as its playlist; or null. */
export function thumbnailUrl(playlistUrl) {
  return /\/playlist\.m3u8$/.test(playlistUrl) ? playlistUrl.replace(/playlist\.m3u8$/, "thumbnail.jpg") : null;
}

/** A search engine or a test reading the page, by what it calls itself. It isn't somebody watching, so
 *  it isn't counted as an open (R8): one that runs scripts would open every clip our list links to. */
export function isCrawler(userAgent) {
  return /bot\/|crawler|spider|slurp|headless|inspectiontool|\+https?:/i.test(userAgent);  // not "bot" alone: Cubot makes phones
}

/** A loader that keeps what it loaded but not a failure: the next call tries again (a
 *  download that failed on a bad connection may work on Try again). */
export function retryable(load) {
  let pending = null;
  return () => (pending ??= load().catch((e) => {
    pending = null;
    throw e;
  }));
}

/** Where "Get the app" goes: the phone's store once its link is set, else the home page.
 *  Safari on an iPad says it's a Mac; only the iPad has touch. */
export function appLink(config, userAgent, touchPoints = 0) {
  const apple = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
  if (apple && config.appStoreUrl) return config.appStoreUrl;
  if (/Android/.test(userAgent) && config.playStoreUrl) return config.playStoreUrl;
  return config.homeUrl;
}
