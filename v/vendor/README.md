# Vendored: hls.js

The web player plays HLS with [hls.js](https://github.com/video-dev/hls.js) in browsers
that can't play it natively. Safari and most phone browsers play it natively and never load
this file.

- **Version:** 1.7.4 (published 2026-10-28), `dist/hls.light.min.js`: the build without
  subtitles, alternate audio or DRM, which the player doesn't use.
- **From:** `npm pack hls.js@1.7.4`, on 2026-12-14. The tarball's integrity matched the
  registry's: `sha512-3GlxGdPvT2YHvQYOt+yOzT/DEior/qJVNIylHA77kgeoBTdQQqi70GwefNEUmHQeNGyjC8U62+bruqW/Tpm+tg==`.
- **This file's SHA-256:** `482cccb3a224554f64d8c2cf0d335dba4a3819bdb726afbfddfe15de4c277d82`.
- **Licence:** Apache-2.0, in [hls.js-LICENSE](hls.js-LICENSE).
- **Under the page's content security policy:** it uses no `eval`, and the player turns its
  worker off (`enableWorker: false`), so no `worker-src` is needed. It plays through
  `blob:` media URLs, which `media-src` allows.

To update: `npm pack hls.js@<version>` in an empty folder, compare the tarball's integrity
with `npm view hls.js@<version> dist.integrity`, copy `package/dist/hls.light.min.js` and
`package/LICENSE` here, and update this file.
