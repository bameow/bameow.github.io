// The web player's settings: production's Supabase URL and publishable key (milestone 4).
// Both are public by design; the database decides what anyone can read. They're also where
// scripts/ios_release.sh takes production's values for an App Store build, so the player and
// the app can't point at different projects. A local run (scripts/serve_player.py) serves a
// config of its own and never edits this file.
export default {
  supabaseUrl: "https://qpjvzccnmshipudqekru.supabase.co",
  publishableKey: "sb_publishable_UMnbFddr31-GWxGB6V75ZQ_1KzPjQ4L",
  homeUrl: "https://bameow.github.io/",
  // The store links are off until the app is in the stores; "Get the app" goes home. Once
  // the App Store page answers (runbook, "Get the app"), set appStoreUrl to
  // "https://apps.apple.com/app/id6846309907".
  appStoreUrl: "",
  playStoreUrl: "",
};
