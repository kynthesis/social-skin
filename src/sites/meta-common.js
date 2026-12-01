/*
 * Variables shared by Meta's sites (the "Comet" design system).
 * Meta colors its UI with CSS custom properties declared on <html>
 * (.__fb-light-mode / .__fb-dark-mode) and on theme classes deeper in the
 * page. Values here are plain colors, not triplets.
 */
(function () {
  "use strict";
  const SS = globalThis.SocialSkin;
  const { rgba, mix } = SS.color;

  SS.metaCommonVars = function (c) {
    return {
      "--web-wash": c.bg,
      "--wash": c.bg,
      "--surface-background": c.bg,
      "--card-background": c.elevated,
      "--card-background-flat": c.elevated,
      "--messenger-card-background": c.bg,
      "--comment-background": c.hover,
      "--background-deemphasized": c.sidebar,
      "--background-emphasized": c.elevated,
      "--popover-background": c.elevated,
      "--hover-overlay": rgba(c.text, 0.06),
      "--press-overlay": rgba(c.text, 0.1),
      "--divider": c.border,
      "--container-border": c.border,
      "--card-border-color": c.border,
      "--list-border-color": c.border,
      "--input-background": c.input,
      "--input-border-color": c.border,
      "--input-border-color-hover": c.textMuted,

      "--primary-text": c.text,
      "--secondary-text": c.textMuted,
      "--placeholder-text": c.textMuted,
      "--disabled-text": mix(c.textMuted, c.bg, 0.4),
      "--text-secondary": c.textMuted,
      "--primary-icon": c.text,
      "--secondary-icon": c.textMuted,
      "--disabled-icon": mix(c.textMuted, c.bg, 0.4),
      "--blue-link": c.link,

      "--accent": c.accent,
      "--primary-button-background": c.accent,
      "--primary-button-text": c.accentText,
      "--secondary-button-background": c.hover,
      "--secondary-button-text": c.text,
      "--disabled-button-background": c.hover,

      "--scroll-thumb": c.border,
    };
  };
})();
