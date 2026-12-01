/*
 * Instagram (instagram.com).
 *
 * Instagram colors its UI with:
 *  - --ig-* variables, written as "r, g, b" triplets and used as
 *    rgb(var(--ig-primary-background)). Declared on
 *    ":root, .__ig-light-mode" / ".__ig-dark-mode".
 *  - The shared Meta (Comet) variables, see meta-common.js.
 *  - The "prism" design-system variables (--background-primary, --text-primary...).
 *  - DM variables (--igd-*, --chat-*), plain colors.
 *  - Chat themes (custom DM themes) re-declare bubble variables on hashed
 *    theme classes inside the thread. content.js finds those classes at
 *    runtime and re-applies these overrides to them.
 *
 * Variable names were checked on the live site (Dec 2026).
 */
(function () {
  "use strict";
  const SS = globalThis.SocialSkin;
  const { triplet: t, rgba, mix } = SS.color;

  function vars(c) {
    const igTriplets = {
      // Surfaces
      "--ig-primary-background": c.bg,
      "--ig-secondary-background": c.sidebar,
      "--ig-elevated-background": c.elevated,
      "--ig-banner-background": c.elevated,
      "--ig-highlight-background": c.hover,
      "--ig-elevated-highlight-background": c.hover,
      "--ig-temporary-highlight": c.hover,
      "--ig-dropdown-background": c.elevated,
      "--ig-menu-background-color": c.elevated,
      "--ig-bubble-background": c.elevated, // profile notes bubble

      // Text and icons
      "--ig-primary-text": c.text,
      "--ig-primary-icon": c.text,
      "--ig-secondary-text": c.textMuted,
      "--ig-secondary-icon": c.textMuted,
      "--ig-tertiary-text": c.textMuted,
      "--ig-tertiary-icon": c.textMuted,
      "--ig-menu-text-color": c.text,
      "--ig-link": c.link,
      "--ig-colors-link-text": c.link,
      "--ig-error-or-destructive": c.danger,
      "--ig-badge": c.danger,

      // Lines
      "--ig-separator": c.border,
      "--ig-elevated-separator": c.border,
      "--ig-stroke": c.border,
      "--ig-tablist-border": c.border,
      "--ig-tab-underline-active": c.text,
      "--ig-focus-stroke": c.accent,

      // Buttons
      "--ig-primary-button": c.accent,
      "--ig-primary-button-hover": mix(c.accent, c.text, 0.12),
      "--ig-colors-button-primary-background": c.accent,
      "--ig-colors-button-primary-background--hover": mix(c.accent, c.text, 0.12),
      "--ig-colors-button-primary-background--pressed": mix(c.accent, c.bg, 0.15),
      "--ig-colors-button-primary-background--disabled": mix(c.accent, c.bg, 0.5),
      "--ig-colors-button-primary-text": c.accentText,
      "--ig-colors-button-primary-link-text": c.link,
      "--ig-colors-button-primary-link-text--hover": c.link,
      "--ig-colors-button-primary-link-text--pressed": c.link,
      "--ig-colors-button-borderless-text": c.accent,
      "--ig-colors-button-borderless-text--hover": mix(c.accent, c.text, 0.2),
      "--ig-colors-button-borderless-text--pressed": mix(c.accent, c.bg, 0.2),
      "--ig-colors-button-secondary-background": c.hover,
      "--ig-colors-button-secondary-background--hover": mix(c.hover, c.text, 0.08),
      "--ig-colors-button-secondary-background--pressed": mix(c.hover, c.text, 0.12),
      "--ig-colors-button-secondary-background--disabled": c.hover,
      "--ig-colors-button-secondary-elevated-background": c.hover,
      "--ig-colors-button-secondary-text": c.text,
      "--ig-colors-button-secondary-text--disabled": c.textMuted,
      "--ig-colors-button-secondary-link-text": c.text,
      "--ig-colors-button-secondary-link-text--hover": c.text,
      "--ig-colors-button-secondary-link-text--pressed": c.text,
      "--ig-secondary-button": c.text,
      "--ig-secondary-button-background": c.hover,
      "--ig-secondary-button-hover": mix(c.hover, c.text, 0.08),
      "--ig-tertiary-button-background": c.elevated,
      "--ig-tertiary-button-border": c.border,
      "--ig-tertiary-button-hover": c.hover,
      "--ig-tertiary-button-text": c.text,

      // Inputs
      "--ig-input-border-primary": c.textMuted,
      "--ig-input-border-secondary": c.border,
      "--ig-input-disabled-background-color": c.input,
      "--ig-input-text-and-icon-primary": c.text,
      "--ig-input-text-and-icon-secondary": c.textMuted,

      // Toggles
      "--ig-toggle-background-on-prism": c.accent,
      "--ig-toggle-background-off-prism": c.border,

      // DM bubbles (default chat theme)
      "--ig-outgoing-message-bubble": c.bubbleOut,
      "--ig-incoming-message-bubble": c.bubbleIn,
    };

    const out = SS.metaCommonVars(c);
    for (const [name, hex] of Object.entries(igTriplets)) out[name] = t(hex);

    Object.assign(out, {
      // Older palette on <html class="_aa4c/_aa4d">
      "--text-secondary": c.textMuted,

      // "Prism" design system
      "--background-primary": c.bg,
      "--background-secondary": c.sidebar,
      "--background-secondary-strong": c.hover,
      "--background-elevated": c.elevated,
      "--background-raised": c.hover,
      "--background-menu-hover": rgba(c.text, 0.08),
      "--background-blur": rgba(c.elevated, 0.8),
      "--background-blur-fallback": c.elevated,
      "--background-blur-strong": rgba(c.elevated, 0.9),
      "--background-blur-strong-fallback": c.elevated,
      "--text-primary": c.text,
      "--text-and-icon-primary": c.text,
      "--text-and-icon-primary-weak": c.textMuted,
      "--text-and-icon-secondary": c.textMuted,
      "--text-and-icon-link": c.link,
      "--border-primary-weaker": c.border,
      "--border-secondary": c.border,

      // DM thread
      "--igd-thread-background-color": c.bg,
      "--igd-thread-background-image": "none",
      "--igd-header-background-color": c.bg,
      "--igd-composer-background-color": c.bg,
      "--igd-composer-input-background-color": c.input,
      "--igd-composer-border-color": c.border,
      "--chat-composer-background-color": c.input,
      "--igd-outgoing-message-text-color": c.bubbleOutText,
      "--igd-incoming-message-text-color": c.bubbleInText,
      "--chat-message-text-color": c.bubbleOutText,
      "--chat-incoming-message-text-color": c.bubbleInText,

      // Custom chat themes
      "--chat-outgoing-message-bubble-background-color": c.bubbleOut,
      "--chat-incoming-message-bubble-background-color": c.bubbleIn,
      "--chat-outgoing-message-background-gradient": "none",
      "--chat-incoming-message-border-color": "transparent",
      "--bubbleContentUserBackgroundColor": c.bubbleOut,
      "--bubbleContentUserColor": c.bubbleOutText,
      "--buttonSendBackgroundColor": c.accent,
    });
    return out;
  }

  function css(c) {
    return `
html, body { background-color: ${c.bg} !important; }
`;
  }

  SS.registerSite({
    id: "instagram",
    name: "Instagram",
    hosts: ["instagram.com"],
    rootSelectors: [
      ":root",
      "html.__ig-light-mode",
      "html.__ig-dark-mode",
      "html.__fb-light-mode",
      "html.__fb-dark-mode",
      ".__ig-light-mode",
      ".__ig-dark-mode",
      ".__fb-light-mode",
      ".__fb-dark-mode",
      "._aa4c",
      "._aa4d",
    ],
    vars,
    css,
  });
})();
