# Contributing to SocialSkin

Plain JavaScript and CSS, no build step. Load the folder as an unpacked extension and reload it after changes.

## Add a theme

1. Copy `src/themes/dracula.js` to `src/themes/<id>.js` and change `id`, `name`, `type` (`"dark"` or `"light"`), `credit` and the colors.
   Every color key is required:
   `bg, sidebar, elevated, hover, border, input, text, textMuted, accent, accentText, link, danger,
   bubbleOut, bubbleOutText, bubbleIn, bubbleInText, statusBar, statusBarText`.
2. Add the file to `manifest.json` (`content_scripts.js`, before `src/sites/`) **and** to `popup/popup.html`.
3. Use a generic name. Don't use product names such as "Facebook", "Instagram", "Messenger", "VS Code", "Excel" or "Word" in theme names.

## Add or fix a site

Sites live in `src/sites/<site>.js` and call `SocialSkin.registerSite({ id, name, hosts, rootSelectors, vars(colors), css(colors) })`.

- `vars(c)` returns the CSS custom properties to override. Find them with DevTools: inspect an element,
  look at the rule that sets its color, and follow the `var(--…)` back to where it is declared.
- Instagram `--ig-*` variables are `"r, g, b"` triplets: use `SocialSkin.color.triplet(hex)`.
- Don't hard-code hashed class names (like `.x1fi1vna`); they change every release. `content.js` finds
  theme classes that re-declare your variables automatically.

Keep the permissions to `storage` plus the site's host match.
