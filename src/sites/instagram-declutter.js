/*
 * Instagram "hide distractions" rules, shown in the floating SocialSkin panel
 * (src/panel.js).
 *
 * Instagram's class names change every release, so elements are found by
 * stable hooks (links, aria-labels, short labels) and tagged with
 * data-ss-hide="<key>". panel.js hides tagged elements whose switch is on.
 */
(function () {
  "use strict";
  const SS = globalThis.SocialSkin;

  function tag(el, key) {
    if (!el) return;
    const cur = el.getAttribute("data-ss-hide") || "";
    if (!cur.split(" ").includes(key)) el.setAttribute("data-ss-hide", (cur + " " + key).trim());
  }

  // Short label text, e.g. "Ad" or "Suggested for you". English UI only.
  function hasLabel(root, re) {
    for (const span of root.querySelectorAll("span")) {
      if (span.childElementCount === 0 && re.test(span.textContent.trim())) return true;
    }
    return false;
  }

  // Walk up from el while the parent still has nothing but this branch in it.
  function soleWrapper(el, stopAt) {
    let n = el;
    while (n.parentElement && n.parentElement !== stopAt && n.parentElement.childElementCount === 1) n = n.parentElement;
    return n;
  }

  const AD_RE = /^(Sponsored|Ad)$/;
  const SUGGESTED_RE = /^(Suggested for you|Suggested posts|Suggested)$/;
  const NUMBER_RE = /^\d[\d.,]*\s*[KMB]?$/i;

  function scan() {
    const root = document.querySelector("main") || document.body;
    if (!root) return;

    // Feed posts: ads, suggested posts, counts.
    for (const article of root.querySelectorAll("article")) {
      if (hasLabel(article, AD_RE)) tag(article, "ads");
      if (hasLabel(article, SUGGESTED_RE)) tag(article, "suggested");
      const like = article.querySelector('svg[aria-label="Like"], svg[aria-label="Unlike"]');
      if (like) {
        let row = like.parentElement;
        while (row && row !== article && !row.querySelector('svg[aria-label="Comment"]')) row = row.parentElement;
        if (row && row !== article) {
          for (const span of row.querySelectorAll("span")) {
            if (span.childElementCount === 0 && NUMBER_RE.test(span.textContent.trim())) tag(span, "counts");
          }
        }
      }
      for (const a of article.querySelectorAll('a[href*="/liked_by/"]')) tag(a.closest("section") || a, "counts");
    }

    // Sidebar "Suggested for you" block (its "See all" goes to /explore/people/).
    // Grow upward only while the box still starts at the header row, so the
    // account switcher above it stays visible.
    for (const seeAll of document.querySelectorAll('a[href="/explore/people/"]')) {
      if (seeAll.closest("[data-ss-hide~='suggested']")) continue;
      const top = seeAll.getBoundingClientRect().top;
      let block = seeAll;
      while (block.parentElement && block.parentElement.tagName !== "MAIN") {
        const r = block.parentElement.getBoundingClientRect();
        if (Math.abs(r.top - top) > 8 || r.height > 600) break;
        block = block.parentElement;
      }
      tag(block, "suggested");
    }

    // Stories bar: the outermost block around the story buttons that holds no posts.
    const story = root.querySelector('[aria-label^="Story by"]');
    if (story) {
      let bar = story;
      while (bar.parentElement && bar.parentElement !== root && !bar.parentElement.querySelector("article") && bar.parentElement.getBoundingClientRect().height < 220) {
        bar = bar.parentElement;
      }
      tag(bar, "stories");
    }

    // Left navigation links.
    for (const a of document.querySelectorAll('a[href="/reels/"]')) tag(soleWrapper(a), "reels");
    for (const a of document.querySelectorAll('a[href$="/reels/"][role="tab"], a[href$="/reels/"][aria-selected]')) tag(a, "reels");
    const meta = document.querySelector('svg[aria-label="Also from Meta"]');
    if (meta) {
      const item = meta.closest('a, [role="link"], [role="button"]');
      if (item) tag(soleWrapper(item), "metaLinks");
    }

    // Floating "Messages" bubble (bottom right, not the nav link).
    for (const svg of document.querySelectorAll('svg[aria-label="Messages"]')) {
      if (svg.closest("nav, a")) continue;
      let n = svg;
      while (n && n !== document.body && getComputedStyle(n).position !== "fixed") n = n.parentElement;
      if (n && n !== document.body) tag(n, "messagesBubble");
    }
  }

  /* ---------- Direct (DM) inbox: hide the chat list ---------- */

  const DM_BTN_ID = "socialskin-dm-collapse";
  const DM_COL = "data-ss-dmcol";

  // The chat list is the left column of /direct/ pages: the narrow ancestor
  // of the "Messages" heading that sits next to the open thread. When the
  // list is hidden, the column shrinks to a strip that holds only our button.
  function findDmColumn() {
    const known = document.querySelector(`[${DM_COL}]`);
    if (known && known.isConnected) return known;
    const h1 = [...document.querySelectorAll("h1")].find((h) => h.getBoundingClientRect().left < 560 && h.offsetParent);
    if (!h1) return null;
    let col = h1;
    while (col.parentElement && col.parentElement !== document.body && col.parentElement.getBoundingClientRect().width <= 560) {
      col = col.parentElement;
    }
    if (col === h1 || col.getBoundingClientRect().height < 300) return null;
    col.setAttribute(DM_COL, "");
    return col;
  }

  function scanDirect() {
    if (!location.pathname.startsWith("/direct/")) return;
    const col = findDmColumn();
    if (col) placeDmButton(col);
  }

  const ICON_SHOW =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M13 10l2 2-2 2"/></svg>';
  const ICON_HIDE =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M16 10l-2 2 2 2"/></svg>';

  function placeDmButton(col) {
    const collapsed = !!SS.declutterState().dmCompact;
    let btn = document.getElementById(DM_BTN_ID);
    if (!btn) {
      btn = document.createElement("button");
      btn.id = DM_BTN_ID;
      btn.type = "button";
      btn.addEventListener("mouseenter", () => (btn.style.background = "rgba(127,127,127,.18)"));
      btn.addEventListener("mouseleave", () => (btn.style.background = "transparent"));
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        SS.setDeclutter("dmCompact", !SS.declutterState().dmCompact);
      });
    }
    // Open: next to the "Messages" heading. Hidden: alone in the strip.
    const h1 = collapsed ? null : col.querySelector("h1");
    if (h1) {
      if (btn.previousElementSibling !== h1) h1.insertAdjacentElement("afterend", btn);
    } else if (collapsed && btn.parentElement !== col) {
      col.prepend(btn);
    }
    btn.style.cssText =
      "all:unset;display:inline-grid;place-items:center;width:32px;height:32px;border-radius:50%;cursor:pointer;" +
      "color:inherit;vertical-align:middle;" +
      (collapsed ? "margin:24px auto 0;align-self:center;" : "margin:0 auto 0 6px;");
    const label = collapsed ? "Show the chat list" : "Hide the chat list";
    if (btn.getAttribute("aria-label") !== label) {
      btn.setAttribute("aria-label", label);
      btn.title = label;
      btn.setAttribute("aria-pressed", String(collapsed));
      btn.innerHTML = collapsed ? ICON_SHOW : ICON_HIDE;
    }
  }

  const DM_LIST_CSS = `
[${DM_COL}] { width: 56px !important; min-width: 56px !important; max-width: 56px !important; flex: none !important; display: flex !important; flex-direction: column !important; }
[${DM_COL}] > :not(#${DM_BTN_ID}) { display: none !important; }
`;

  /* ---------- Direct thread: code editor look ---------- */

  // Messages are [role=article][aria-roledescription=message] inside the
  // IGDMessagesList pagelet. Rows get a line number; bubbles become plain
  // lines prefixed with the sender; media turns into a click-to-view line.
  function scanEditor() {
    const list = document.querySelector('[data-pagelet="IGDMessagesList"]');
    if (!list) return;
    // Thread header becomes an editor tab: drop the avatar, keep the name.
    const header = document.querySelector('[data-pagelet^="IGDInboxHeader"]');
    const tab = header && header.querySelector('a[href^="/"]');
    if (tab && !tab.hasAttribute("data-ss-tab")) {
      tab.setAttribute("data-ss-tab", "");
      const img = tab.querySelector("img");
      if (img) {
        let box = img;
        while (box.parentElement && box.parentElement !== tab && !box.parentElement.textContent.trim()) box = box.parentElement;
        if (box.parentElement !== tab || tab.textContent.trim()) box.setAttribute("data-ss-edhide", "");
      }
    }
    // Composer: a prompt in front of the text box.
    const box = document.querySelector('[data-pagelet^="IGDComposer"] [role="textbox"]');
    if (box && box.parentElement && !box.parentElement.hasAttribute("data-ss-prompt")) box.parentElement.setAttribute("data-ss-prompt", "");
    if (!list.hasAttribute("data-ss-editor")) list.setAttribute("data-ss-editor", "");
    for (const row of list.querySelectorAll('[role="group"][tabindex="-1"]')) {
      const art = row.querySelector('[role="article"][aria-roledescription="message"]');
      if (!art) {
        if (!row.hasAttribute("data-ss-meta") && row.textContent.trim()) row.setAttribute("data-ss-meta", "");
        continue;
      }
      // Time separators ("5:21 PM") sit right before the row they head.
      const prev = row.previousElementSibling;
      if (prev && !prev.hasAttribute("data-ss-meta") && !prev.querySelector('[role="article"]') && prev.textContent.trim()) {
        prev.setAttribute("data-ss-meta", "");
      }
      if (row.hasAttribute("data-ss-line") && art.hasAttribute("data-ss-kind")) continue;
      row.setAttribute("data-ss-line", "");

      // Sender: "React to message from <username>" (English UI); else the side it sits on.
      const react = row.querySelector('svg[aria-label^="React to message from "]');
      const rb = row.getBoundingClientRect();
      const ab = art.getBoundingClientRect();
      const mine = ab.left + ab.width / 2 > rb.left + rb.width / 2;
      const sender = react ? react.getAttribute("aria-label").slice("React to message from ".length) : mine ? "you" : "them";
      art.setAttribute("data-ss-sender", sender);
      art.setAttribute("data-ss-side", mine ? "out" : "in");

      // Left-align everything between the row and the message, and drop the
      // avatar column and spacers next to it.
      for (let el = art; el && el !== row; el = el.parentElement) {
        if (el !== art) el.setAttribute("data-ss-align", "");
        for (const sib of el.parentElement ? el.parentElement.children : []) {
          if (sib === el || sib.querySelector('[role="article"]')) continue;
          if (sib.querySelector('[role="button"] svg')) {
            sib.setAttribute("data-ss-actions", ""); // react / reply / more: shown on hover
          } else if (sib.querySelector('img, a[aria-label^="Open the profile"]') || !sib.textContent.trim()) {
            sib.setAttribute("data-ss-gutterhide", "");
          } else {
            sib.setAttribute("data-ss-note", ""); // e.g. "Edited": move after the message
          }
        }
      }

      // Media: big image, video, audio or an empty (attachment-only) message.
      const bigImg = [...art.querySelectorAll("img")].some((i) => i.getBoundingClientRect().width > 60 || i.naturalWidth > 60);
      const kind = art.querySelector("video")
        ? "video"
        : art.querySelector("audio, [aria-label*='audio' i], [aria-label*='voice' i]")
        ? "audio"
        : bigImg
        ? "image"
        : !art.textContent.trim()
        ? "attachment"
        : "text";
      art.setAttribute("data-ss-kind", kind);
    }
  }

  // First click on a hidden media line reveals it instead of opening it.
  document.addEventListener(
    "click",
    (e) => {
      if (!SS.declutterState || !SS.declutterState().codeEditor) return;
      const art = e.target.closest && e.target.closest('[data-ss-editor] [data-ss-kind]:not([data-ss-kind="text"]):not([data-ss-revealed])');
      if (!art) return;
      e.preventDefault();
      e.stopPropagation();
      art.setAttribute("data-ss-revealed", "");
    },
    true
  );

  const ED = "[data-ss-editor]";
  const MEDIA = `${ED} [data-ss-kind]:not([data-ss-kind="text"]):not([data-ss-revealed])`;
  const TEXT = `${ED} [role="article"][data-ss-kind="text"]`;
  const HEADER = '[data-pagelet^="IGDInboxHeader"]';
  const COMPOSER = '[data-pagelet^="IGDComposer"]';
  // Each message reads as one line of an object literal:
  //   12  khoa.levi: "see you at 8",
  //   13  you: /* image: click to view */
  // Colors come from the theme's syntax palette (--ss-* in core.js).
  const EDITOR_CSS = `
${ED}, ${HEADER}, ${COMPOSER} { font-family: ${SS.CODE_FONT} !important; }
${ED} *, ${HEADER} *, ${COMPOSER} * { font-family: inherit !important; }
${ED} { counter-reset: ssline; }

${ED} [data-ss-line] { counter-increment: ssline; display: flex !important; align-items: flex-start; margin: 0 !important; padding: 0 !important; }
${ED} [data-ss-line]:hover { background: var(--ss-line-highlight, rgba(127,127,127,.12)); }
${ED} [data-ss-line]::before {
  content: counter(ssline); flex: none; width: 48px; padding-right: 22px;
  text-align: right; font-size: 12px; line-height: 22px;
  color: var(--ss-comment, rgb(var(--ig-secondary-text))); opacity: .75;
}
${ED} [data-ss-line]:hover::before { color: rgb(var(--ig-primary-text)); opacity: 1; }
${ED} [data-ss-line] > * { flex: 1; min-width: 0; }
${ED} [data-ss-align] {
  justify-content: flex-start !important; align-items: flex-start !important; flex-direction: row !important;
  margin: 0 !important; padding: 0 !important; max-width: none !important; width: auto !important;
}
${ED} [data-ss-gutterhide] { display: none !important; }
${ED} [data-ss-note] { order: 2; margin: 0 0 0 12px !important; align-self: center; font-size: 12px; font-style: italic; }
${ED} [data-ss-note], ${ED} [data-ss-note] * { color: var(--ss-comment) !important; background: transparent !important; border-color: transparent !important; }
${ED} [data-ss-note]::before { content: "// "; }
${ED} [data-ss-revealed] { align-items: flex-start !important; }
${ED} [data-ss-actions] { order: 3; margin-left: 12px !important; visibility: hidden; align-self: center; }
${ED} [data-ss-line]:hover [data-ss-actions] { visibility: visible; }

${ED} [role="article"] { display: flex !important; align-items: baseline; flex-wrap: wrap; font-size: 13.5px; line-height: 22px; }
${ED} [role="article"] [role="presentation"] {
  background: transparent !important; background-image: none !important; border: 0 !important;
  border-radius: 0 !important; box-shadow: none !important; padding: 0 !important; margin: 0 !important;
  min-height: 0 !important; max-width: none !important; outline: 0 !important;
}
${ED} [role="article"] [role="presentation"] * { color: inherit !important; font-size: inherit !important; line-height: inherit !important; }
${ED} [role="article"][data-ss-sender]::before {
  content: attr(data-ss-sender); flex: none; color: var(--ss-property, rgb(var(--ig-link)));
}
${ED} [role="article"][data-ss-side="out"]::before { color: var(--ss-keyword, rgb(var(--ig-primary-button))); }
${ED} [role="article"][data-ss-sender] > * { display: flex; align-items: baseline; }
${ED} [role="article"][data-ss-sender] > *::before { content: ":"; margin-right: 1ch; color: var(--ss-punct, inherit); }
${TEXT} [role="presentation"], ${TEXT} [role="presentation"] div, ${TEXT} [role="presentation"] span { display: inline !important; padding: 0 !important; }
${TEXT} [role="presentation"] *::before, ${TEXT} [role="presentation"] *::after { display: none !important; }
${ED} [role="article"] * { background-color: transparent !important; box-shadow: none !important; }
${TEXT} [role="presentation"] { color: var(--ss-string, rgb(var(--ig-primary-text))) !important; white-space: pre-wrap; }
${TEXT} [role="presentation"]::before, ${TEXT} [role="presentation"]::after { content: '"'; }
${TEXT}::after { content: ","; color: var(--ss-punct, inherit); }
${ED} a { color: var(--ss-func, rgb(var(--ig-link))) !important; text-decoration: underline !important; }

${MEDIA} > * > * { display: none !important; }
${MEDIA}::after {
  content: "/* " attr(data-ss-kind) ": click to view */"; cursor: pointer; font-style: italic;
  color: var(--ss-comment, rgb(var(--ig-secondary-text)));
}
${MEDIA}:hover::after { color: rgb(var(--ig-primary-text)); text-decoration: underline; }

${ED} [data-ss-meta] {
  display: flex !important; flex-direction: row !important; align-items: center !important; justify-content: flex-start !important;
  padding: 6px 0 6px 70px !important; font-size: 12.5px; font-style: italic;
}
${ED} [data-ss-meta], ${ED} [data-ss-meta] * { color: var(--ss-comment, rgb(var(--ig-secondary-text))) !important; }
${ED} [data-ss-meta]::before { content: "// "; white-space: pre; }
${ED} [data-ss-meta] * {
  justify-content: flex-start !important; align-items: flex-start !important; text-align: left !important;
  margin: 0 !important; padding: 0 !important; width: auto !important; font-size: inherit !important;
}

${HEADER} { background: rgb(var(--ig-secondary-background)) !important; border-bottom: 1px solid rgb(var(--ig-separator)) !important; }
${HEADER} > div, ${HEADER} > div > div { background: transparent !important; }
[data-ss-edhide] { display: none !important; }
[data-ss-tab] {
  display: flex !important; align-items: center; gap: 8px; padding: 6px 16px !important; margin: -16px 0 -17px -16px !important;
  min-height: 76px; box-sizing: border-box; background: rgb(var(--ig-primary-background)) !important;
  border-top: 2px solid var(--ss-keyword, rgb(var(--ig-primary-button))) !important; border-right: 1px solid rgb(var(--ig-separator)) !important;
  border-radius: 0 !important; text-decoration: none !important;
}
[data-ss-tab]::before { content: "{ }"; font-weight: 700; font-size: 13px; color: var(--ss-func, rgb(var(--ig-link))); }
[data-ss-tab] h2, [data-ss-tab] h2 * { font-size: 13.5px !important; font-weight: 500 !important; }

${COMPOSER} { border-top: 1px solid rgb(var(--ig-separator)) !important; }
${COMPOSER} div { border-radius: 3px !important; }
[data-ss-prompt]::before {
  content: "\\276F"; flex: none; margin-right: 10px; font-weight: 700; color: var(--ss-func, rgb(var(--ig-link)));
}
div[role="textbox"][contenteditable="true"] { font-family: ${SS.CODE_FONT} !important; }
`;

  SS.registerDeclutter({
    site: "instagram",
    title: "Hide on Instagram",
    items: [
      { key: "ads", label: "Ads and sponsored posts", default: true },
      { key: "suggested", label: "Suggested accounts and posts", default: true },
      { key: "stories", label: "Stories bar", default: false },
      { key: "reels", label: "Reels", default: false },
      { key: "counts", label: "Like and comment counts", default: false },
      { key: "messagesBubble", label: "Floating Messages bubble", default: false },
      { key: "metaLinks", label: "\u201cAlso from Meta\u201d menu", default: false },
      { key: "dmCompact", label: "Hide the chat list", default: false, group: "Direct messages", css: DM_LIST_CSS },
      { key: "codeEditor", label: "Code editor look for chats", default: false, group: "Direct messages", css: EDITOR_CSS },
    ],
    scan() {
      scan();
      scanDirect();
      if (SS.declutterState && SS.declutterState().codeEditor) scanEditor();
    },
  });
})();
