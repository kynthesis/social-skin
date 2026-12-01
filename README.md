# 🎨 SocialSkin

[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-db61a2?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/kynthesis)

Themes for social media: dark mode, code-editor palettes (Dracula, Monokai, One Dark, Dark+…) and more.
Free, open-source Chrome extension.

**Works with:** Instagram. Facebook and Messenger are next.

## Features

- 6 themes: Dark+, One Dark, Dracula, Monokai Classic, Solarized Dark, GitHub Light
- Themes the feed, explore, reels, profiles, notifications, search, dialogs and DMs, including message bubbles and custom chat themes
- On/off switch
- Code font: monospace text everywhere
- Status bar: an editor-style bar at the bottom of the page
- Floating SocialSkin button: a draggable button on the page that opens all settings (on/off, theme,
  code font, status bar) without going to the toolbar
- Hide distractions on Instagram, from the floating button: ads and sponsored posts, suggested accounts
  and posts, the Stories bar, Reels, like and comment counts, the floating Messages bubble and the
  "Also from Meta" menu. Ads and suggestions are hidden by default.
- Hide the chat list on Instagram: a button next to "Messages" in the inbox folds the whole
  conversation list (names, avatars, previews and notes) into a thin strip, so the open chat gets
  the full width. Click it again to bring the list back. Also available in the floating panel.
- Code editor look for Instagram chats (floating panel, "Direct messages"): every message becomes a
  line of code with a line number, colored with the theme's syntax colors. Pick the language:
  JavaScript (`const khoa_levi = "hi";`), TypeScript, Python (`khoa_levi = "hi"`), Go, Rust, C or
  JSON. A names setting works as an anonymizer on DM pages, with or without the code look: real names,
  anonymous (`me`, `user1`, `user2`...), code aliases (`self`, `peer1`...) or hidden. It covers the
  chat lines, the chat header and the chat list, and hides avatars and the notes tray. The chat
  header becomes an editor tab with the file extension, the message box gets a `❯` prompt,
  timestamps become comments in the language's style, and images, videos, audio and other
  attachments stay hidden as `/* image: click to view */` until you click them, even after
  scrolling. Ad, suggestion and sender detection reads Instagram's English labels.
- Stealth mode on Instagram (floating panel, "Stealth"): text in public and look like you're coding.
  One switch turns on the code editor look, code aliases for names, the folded chat list and every
  "hide" option. The browser tab reads `chat.py — workspace` with a matching file icon, Instagram's
  logo is hidden, Instagram's icons (navigation, chat, reactions, posts) turn into editor-style
  icons that still work, an editor status bar sits at the bottom, and messages stay blurred until
  you hover a line (switch "Blur messages until hover" off to read them plainly). Press Esc twice to swap the page for a believable code file, and twice again to
  come back. Turning it off restores your earlier settings.
- Open tabs update live when you change a setting

## Privacy

SocialSkin only asks for the `storage` permission, to remember your settings, plus access to the sites it themes.
No tracking, no analytics, no remote code. Nothing leaves your browser.

## Install (developer mode)

1. Download or clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the repository folder.
4. Open Instagram and pick a theme from the SocialSkin toolbar button.

## How it works

Instagram colors its interface with CSS custom properties. SocialSkin overrides them with `!important`
in a single `<style id="socialskin-style">` element. Some variables are re-declared deeper in the page
(for example custom DM chat themes) on class names that change with every Instagram release, so the
content script also scans the page's stylesheets for those rules and applies the theme to them too.

```
manifest.json
src/core.js              registries, defaults, color helpers, shared CSS
src/config.js            donate and repository links
src/content.js           injects the theme, runtime scope scan, live updates
src/themes/*.js          one file per theme
src/sites/meta-common.js variables shared by Meta sites
src/sites/instagram.js   Instagram variables
src/sites/instagram-declutter.js  Instagram "hide distractions" rules
src/panel.js             floating SocialSkin button and on-page settings panel
popup/                   toolbar popup
```

See [CONTRIBUTING.md](CONTRIBUTING.md) to add a theme or a site.

## Support

SocialSkin is free and MIT licensed. If you like it, you can support development on
[GitHub Sponsors](https://github.com/sponsors/kynthesis). There's also a Sponsor button in the toolbar popup
and the floating SocialSkin panel.

Supporters get their name in this README and a vote on the next themes and sites.

### Supporters

Be the first! ❤️

## Disclaimer

SocialSkin is an independent project. It is not affiliated with, endorsed by or sponsored by Meta Platforms, Inc.
or Microsoft Corporation. Instagram, Facebook and Messenger are trademarks of Meta Platforms, Inc.
All other trademarks belong to their owners. Theme palettes credit their original authors in each theme file.
