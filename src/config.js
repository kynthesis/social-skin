/*
 * Links shown in the popup and the floating panel. The Sponsor button
 * stays hidden while DONATE_URL is empty or contains "YOUR_NAME".
 */
(function () {
  "use strict";
  const SS = (globalThis.SocialSkin = globalThis.SocialSkin || {});
  SS.config = {
    DONATE_URL: "https://github.com/sponsors/kynthesis",
    REPO_URL: "https://github.com/kynthesis/social-skin",
  };
})();
