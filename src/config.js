/*
 * Links shown in the popup. The Support button stays hidden until
 * DONATE_URL no longer contains "YOUR_NAME".
 */
(function () {
  "use strict";
  const SS = (globalThis.SocialSkin = globalThis.SocialSkin || {});
  SS.config = {
    DONATE_URL: "https://ko-fi.com/YOUR_NAME",
    REPO_URL: "https://github.com/kynthesis/social-skin",
  };
})();
