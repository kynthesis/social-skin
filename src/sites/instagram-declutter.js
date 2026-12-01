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
    scanNames(col);
  }

  /* ---------- Direct (DM): anonymizer ---------- */

  // Replaces names (and drops avatars) on DM pages. Aliases are drawn with
  // CSS from data-ss-alias, so Instagram's own text nodes stay untouched.
  const NAME_MODES = [
    ["show", "Real names"],
    ["anon", "Anonymous (me, user1\u2026)"],
    ["alias", "Code aliases (self, peer1\u2026)"],
    ["hide", "Hidden"],
  ];
  const NAMES_STYLE_ID = "socialskin-names-style";

  function nameMode() {
    const v = SS.declutterState().codeNames;
    return NAME_MODES.some(([m]) => m === v) ? v : "show";
  }

  // One numbering per chat, so user1 in one chat isn't user1 in the next.
  const threadAliases = new Map(); // name -> number
  const listAliases = new Map();
  let aliasThread = "";
  function aliasOf(name, mine, mode, map) {
    if (mode === "show") return name;
    if (mode === "hide") return "";
    if (mine) return mode === "anon" ? "me" : "self";
    if (!map.has(name)) map.set(name, map.size + 1);
    return (mode === "anon" ? "user" : "peer") + map.get(name);
  }
  function chatAlias(name, mine, mode) {
    if (location.pathname !== aliasThread) {
      aliasThread = location.pathname;
      threadAliases.clear();
    }
    return aliasOf(name, mine, mode, threadAliases);
  }

  const NAMES_CSS = `
[data-ss-anonhide] { display: none !important; }
[data-ss-alias-line] > * { display: none !important; }
[data-ss-alias-line]::before { content: attr(data-ss-alias-line); font-size: 14px; }
[data-ss-anonhdr] > * { display: none !important; }
[data-ss-anonhdr]::after { content: attr(data-ss-alias); font-size: 15px; font-weight: 600; }
[data-pagelet="IGDMessagesList"] a[aria-label^="Open the profile page"] { display: none !important; }
`;

  function scanNames(col) {
    const mode = nameMode();
    let style = document.getElementById(NAMES_STYLE_ID);
    if (mode === "show") {
      if (style) style.remove();
      for (const a of ["data-ss-anonhide", "data-ss-alias-line", "data-ss-anonhdr"]) {
        for (const el of document.querySelectorAll(`[${a}]`)) el.removeAttribute(a);
      }
      return;
    }
    if (!style) {
      style = document.createElement("style");
      style.id = NAMES_STYLE_ID;
      style.textContent = NAMES_CSS;
    }
    if (!style.isConnected) (document.head || document.documentElement).appendChild(style);

    // Chat header: the peer's profile link. Its username matches the
    // "React to message from <username>" labels, so it gets the same alias.
    const header = document.querySelector('[data-pagelet^="IGDInboxHeader"]');
    const link = header && header.querySelector('a[href^="/"]');
    if (link) {
      const user = (link.getAttribute("href") || "").split("/")[1] || "";
      const alias = mode === "hide" ? "chat" : chatAlias(user, false, mode);
      link.setAttribute("data-ss-anonhdr", "");
      if (link.getAttribute("data-ss-alias") !== alias) link.setAttribute("data-ss-alias", alias);
    }

    if (!col) return;
    // Chat list rows: avatar box, then a text column whose first line is the name.
    for (const img of col.querySelectorAll('[role="button"] img')) {
      const row = img.closest('[role="button"]');
      let box = img;
      while (box.parentElement && box.parentElement !== row && !box.parentElement.textContent.trim()) box = box.parentElement;
      if (!box.parentElement || box.parentElement === row) continue;
      const textCol = box.nextElementSibling;
      if (!textCol || !textCol.textContent.trim()) continue;
      let nameLine = null;
      for (const el of textCol.querySelectorAll("div")) {
        if (el.childElementCount !== 2) continue;
        const [a, b] = el.children;
        if (b.getBoundingClientRect().top >= a.getBoundingClientRect().bottom - 1) {
          nameLine = a;
          break;
        }
      }
      if (!nameLine) continue;
      box.setAttribute("data-ss-anonhide", "");
      const name = nameLine.textContent.trim();
      if (mode === "hide") {
        nameLine.setAttribute("data-ss-anonhide", "");
        nameLine.removeAttribute("data-ss-alias-line");
      } else {
        nameLine.removeAttribute("data-ss-anonhide");
        // The list reuses rows while scrolling, so re-alias when the name changes.
        const alias = aliasOf(name, false, mode, listAliases);
        if (nameLine.getAttribute("data-ss-alias-line") !== alias) nameLine.setAttribute("data-ss-alias-line", alias);
      }
    }
    // Notes tray above the list: avatars with names.
    for (const ul of col.querySelectorAll("ul")) {
      if (!ul.querySelector("img") || ul.closest('[role="button"]')) continue;
      let tray = ul;
      while (
        tray.parentElement &&
        tray.parentElement !== col &&
        tray.parentElement.getBoundingClientRect().height < 200 &&
        !tray.parentElement.querySelector("h1, input")
      ) {
        tray = tray.parentElement;
      }
      tray.setAttribute("data-ss-anonhide", "");
    }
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
  // IGDMessagesList pagelet. Each one becomes a line of code in the chosen
  // language, built from pseudo-elements around Instagram's own nodes:
  //   [kwhost]::before  article::before  child::before  "text"  article::after
  //   const             khoa_levi         " = "          "hi"    ";"
  // Language-wide tokens are CSS variables (see langVars); the identifier is
  // per message (data-ss-ident).
  const LANGS = {
    js: { label: "JavaScript", ext: ".js", kw: "const ", op: " = ", term: ";", cmt: "// ", media: ["/* ", " */"] },
    ts: { label: "TypeScript", ext: ".ts", kw: "const ", op: ": string = ", term: ";", cmt: "// ", media: ["/* ", " */"] },
    py: { label: "Python", ext: ".py", kw: "", op: " = ", term: "", cmt: "# ", media: ["None  # ", ""] },
    go: { label: "Go", ext: ".go", kw: "", op: " := ", term: "", cmt: "// ", media: ["/* ", " */"] },
    rs: { label: "Rust", ext: ".rs", kw: "let ", op: " = ", term: ";", cmt: "// ", media: ["/* ", " */"] },
    c: { label: "C", ext: ".c", kw: "char *", op: " = ", term: ";", cmt: "// ", media: ["/* ", " */"] },
    json: { label: "JSON", ext: ".json", kw: "", op: ": ", term: ",", cmt: "// ", media: ["null /* ", " */"], quoteKeys: true },
  };
  const VARS_ID = "socialskin-editor-vars";

  function editorPrefs() {
    const st = SS.declutterState();
    const lang = LANGS[st.codeLang] ? st.codeLang : "js";
    const names = nameMode();
    return { lang, names, key: lang + "/" + names };
  }

  const css = (s) => JSON.stringify(s);
  function langVars(p) {
    const L = LANGS[p.lang];
    const hide = p.names === "hide";
    return `:root {
  --ss-kw: ${css(hide ? "" : L.kw)}; --ss-op: ${css(hide ? "" : L.op)}; --ss-term: ${css(L.term)};
  --ss-cmt: ${css(L.cmt)}; --ss-ext: ${css(L.ext)};
  --ss-media-pre: ${css(L.media[0])}; --ss-media-post: ${css(L.media[1])};
}`;
  }

  function identifier(name, lang) {
    if (!name) return "";
    if (LANGS[lang].quoteKeys) return JSON.stringify(name);
    let id = name.replace(/[^\p{L}\p{N}_$]/gu, "_");
    if (/^\p{N}/u.test(id)) id = "_" + id;
    return id;
  }

  // Message content fingerprint. Instagram recycles message nodes while you
  // scroll, so a node that held text can later hold a photo: anything we
  // decided about a node is redone when its fingerprint changes.
  function contentSig(art) {
    let sig = art.textContent.length + ":" + art.textContent.slice(0, 40);
    for (const m of art.querySelectorAll("img, video")) {
      sig += "|" + m.tagName + (m.currentSrc || m.src || "").slice(-48) + (m.complete === false ? "~" : "");
    }
    return sig;
  }
  const revealedSigs = new Set();
  const watched = new WeakSet();
  const sideOf = new Map(); // sender -> true when it is you

  function scanEditor() {
    const list = document.querySelector('[data-pagelet="IGDMessagesList"]');
    if (!list) return;
    const prefs = editorPrefs();

    let vars = document.getElementById(VARS_ID);
    if (!vars) {
      vars = document.createElement("style");
      vars.id = VARS_ID;
    }
    if (!vars.isConnected) (document.head || document.documentElement).appendChild(vars);
    const varCss = langVars(prefs);
    if (vars.textContent !== varCss) vars.textContent = varCss;

    // Thread header becomes an editor tab: drop the avatar, keep the name.
    const header = document.querySelector('[data-pagelet^="IGDInboxHeader"]');
    const tab = header && header.querySelector('a[href^="/"]');
    if (tab) {
      if (!tab.hasAttribute("data-ss-tab")) {
        tab.setAttribute("data-ss-tab", "");
        const img = tab.querySelector("img");
        if (img) {
          let box = img;
          while (box.parentElement && box.parentElement !== tab && !box.parentElement.textContent.trim()) box = box.parentElement;
          if (box.parentElement !== tab || tab.textContent.trim()) box.setAttribute("data-ss-edhide", "");
        }
      }
      if (tab.getAttribute("data-ss-names") !== prefs.names) tab.setAttribute("data-ss-names", prefs.names);
    }
    // Composer: a prompt in front of the text box.
    const box = document.querySelector('[data-pagelet^="IGDComposer"] [role="textbox"]');
    if (box && box.parentElement && !box.parentElement.hasAttribute("data-ss-prompt")) box.parentElement.setAttribute("data-ss-prompt", "");

    if (!list.hasAttribute("data-ss-editor")) list.setAttribute("data-ss-editor", "");
    if (list.getAttribute("data-ss-names") !== prefs.names) list.setAttribute("data-ss-names", prefs.names);
    if (!watched.has(list)) {
      // New messages appear while scrolling back: style them right away.
      watched.add(list);
      new MutationObserver(queueEditor).observe(list, { childList: true, subtree: true });
    }

    for (const row of list.querySelectorAll('[role="group"][tabindex="-1"]')) {
      const art = row.querySelector('[role="article"][aria-roledescription="message"]');
      if (!art) {
        if (!row.hasAttribute("data-ss-meta") && row.textContent.trim()) row.setAttribute("data-ss-meta", "");
        continue;
      }
      if (row.hasAttribute("data-ss-meta")) row.removeAttribute("data-ss-meta");
      // Time separators ("5:21 PM") sit right before the row they head.
      const prev = row.previousElementSibling;
      if (prev && !prev.hasAttribute("data-ss-meta") && !prev.querySelector('[role="article"]') && prev.textContent.trim()) {
        prev.setAttribute("data-ss-meta", "");
      }

      const content = contentSig(art);
      const sig = prefs.key + "#" + content;
      if (art.getAttribute("data-ss-sig") === sig) continue;
      art.setAttribute("data-ss-sig", sig);
      row.setAttribute("data-ss-line", "");
      if (revealedSigs.has(content)) art.setAttribute("data-ss-revealed", "");
      else art.removeAttribute("data-ss-revealed");

      // Sender: "React to message from <username>" (English UI); else the side it sits on.
      // Which side it sits on can only be measured before our alignment CSS
      // applies to the row; after that, go by what we learned per sender.
      const react = row.querySelector('svg[aria-label^="React to message from "]');
      const name = react ? react.getAttribute("aria-label").slice("React to message from ".length) : "";
      let mine;
      if (!row.querySelector("[data-ss-align]")) {
        const rb = row.getBoundingClientRect();
        const ab = art.getBoundingClientRect();
        mine = ab.left + ab.width / 2 > rb.left + rb.width / 2;
        if (name) sideOf.set(name, mine);
      } else {
        mine = name && sideOf.has(name) ? sideOf.get(name) : art.getAttribute("data-ss-side") === "out";
      }
      const sender = name || (mine ? "you" : "them");
      const shown = chatAlias(sender, mine, prefs.names);
      art.setAttribute("data-ss-sender", sender);
      art.setAttribute("data-ss-ident", identifier(shown, prefs.lang));
      art.setAttribute("data-ss-side", mine ? "out" : "in");
      if (art.parentElement) art.parentElement.setAttribute("data-ss-kwhost", "");

      // Left-align everything between the row and the message, and drop the
      // avatar column and spacers next to it.
      for (let el = art; el && el !== row; el = el.parentElement) {
        if (el !== art) el.setAttribute("data-ss-align", "");
        for (const sib of el.parentElement ? el.parentElement.children : []) {
          if (sib === el || sib.querySelector('[role="article"]')) continue;
          sib.removeAttribute("data-ss-actions");
          sib.removeAttribute("data-ss-gutterhide");
          sib.removeAttribute("data-ss-note");
          if (sib.querySelector('[role="button"] svg')) {
            sib.setAttribute("data-ss-actions", ""); // react / reply / more: shown on hover
          } else if (sib.querySelector('img, a[aria-label^="Open the profile"]') || !sib.textContent.trim()) {
            sib.setAttribute("data-ss-gutterhide", "");
          } else {
            sib.setAttribute("data-ss-note", ""); // e.g. "Edited": move after the message
          }
        }
      }

      // Media: video, audio, a large or still-loading image, or an empty
      // (attachment-only) message.
      const imgs = [...art.querySelectorAll("img")];
      const noText = !art.textContent.trim();
      for (const i of imgs) {
        // Measure before our own CSS hides it; once marked, keep the mark for that src.
        const src = i.currentSrc || i.src || "";
        const big =
          noText || i.getAttribute("data-ss-media") === src || i.getBoundingClientRect().width > 40 || i.naturalWidth > 60 || !i.complete;
        if (big) i.setAttribute("data-ss-media", src);
        else i.removeAttribute("data-ss-media");
      }
      const kind = art.querySelector("video")
        ? "video"
        : art.querySelector("audio, [aria-label*='audio' i], [aria-label*='voice' i]")
        ? "audio"
        : imgs.some((i) => i.hasAttribute("data-ss-media")) && noText
        ? "image"
        : noText
        ? "attachment"
        : "text";
      art.setAttribute("data-ss-kind", kind);
      const L = LANGS[prefs.lang];
      const holder = art.firstElementChild;
      if (holder) holder.setAttribute("data-ss-ph", L.media[0] + kind + ": click to view" + L.media[1]);
    }
  }

  // Instagram swaps message content on scroll and when images load, without
  // always adding nodes. Re-check shortly after either.
  let editorTimer = 0;
  function queueEditor() {
    if (!SS.declutterState || !SS.declutterState().codeEditor || editorTimer) return;
    editorTimer = setTimeout(() => {
      editorTimer = 0;
      scanEditor();
    }, 30);
  }
  document.addEventListener("scroll", queueEditor, { capture: true, passive: true });
  document.addEventListener("load", (e) => {
    if (e.target && e.target.closest && e.target.closest("[data-ss-editor]")) queueEditor();
  }, true);

  // First click on a hidden media line reveals it instead of opening it.
  document.addEventListener(
    "click",
    (e) => {
      if (!SS.declutterState || !SS.declutterState().codeEditor) return;
      const art = e.target.closest && e.target.closest('[data-ss-editor] [role="article"]:not([data-ss-revealed])');
      if (!art) return;
      const kind = art.getAttribute("data-ss-kind");
      if (kind === "text" && !art.querySelector("[data-ss-media], video")) return;
      e.preventDefault();
      e.stopPropagation();
      art.setAttribute("data-ss-revealed", "");
      revealedSigs.add(contentSig(art));
    },
    true
  );

  const ED = "[data-ss-editor]";
  const MEDIA = `${ED} [data-ss-kind]:not([data-ss-kind="text"]):not([data-ss-revealed])`;
  const TEXT = `${ED} [role="article"][data-ss-kind="text"]`;
  const HEADER = '[data-pagelet^="IGDInboxHeader"]';
  const COMPOSER = '[data-pagelet^="IGDComposer"]';
  // Each message reads as one line of code, for example in JavaScript:
  //   12  const khoa_levi = "see you at 8";
  //   13  const me = /* image: click to view */;
  // Colors come from the theme's syntax palette (--ss-* in core.js); the
  // language tokens come from langVars().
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
${ED}:not([data-ss-names="show"]) [data-ss-note] { display: none !important; }
${ED} [data-ss-note]::before { content: var(--ss-cmt, "// "); white-space: pre; }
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
${ED} [data-ss-kwhost]::before { content: var(--ss-kw, ""); flex: none; white-space: pre; line-height: 22px; font-size: 13.5px; color: var(--ss-keyword, rgb(var(--ig-primary-button))); }
${ED} [role="article"][data-ss-ident]::before {
  content: attr(data-ss-ident); flex: none; color: var(--ss-property, rgb(var(--ig-link)));
}
${ED} [role="article"][data-ss-side="out"]::before { color: var(--ss-func, rgb(var(--ig-primary-button))); }
${ED} [role="article"][data-ss-ident] > * { display: flex; align-items: baseline; }
${ED} [role="article"][data-ss-ident] > *::before { content: var(--ss-op, ": "); white-space: pre; color: var(--ss-punct, inherit); }
${ED} [role="article"][data-ss-ident]::after { content: var(--ss-term, ""); color: var(--ss-punct, inherit); }
${ED} [role="article"]:not([data-ss-revealed]) :is([data-ss-media], video) { display: none !important; }
${ED} [role="article"]:not([data-ss-sig]) { visibility: hidden !important; }
${TEXT} [role="presentation"], ${TEXT} [role="presentation"] div, ${TEXT} [role="presentation"] span { display: inline !important; padding: 0 !important; }
${TEXT} [role="presentation"] *::before, ${TEXT} [role="presentation"] *::after { display: none !important; }
${ED} [role="article"] * { background-color: transparent !important; box-shadow: none !important; }
${TEXT} [role="presentation"] { color: var(--ss-string, rgb(var(--ig-primary-text))) !important; white-space: pre-wrap; }
${TEXT} [role="presentation"]::before, ${TEXT} [role="presentation"]::after { content: '"'; }
${ED} a { color: var(--ss-func, rgb(var(--ig-link))) !important; text-decoration: underline !important; }

${MEDIA} > * > * { display: none !important; }
${MEDIA} > [data-ss-ph]::after {
  content: attr(data-ss-ph); cursor: pointer; font-style: italic; white-space: pre;
  color: var(--ss-comment, rgb(var(--ig-secondary-text)));
}
${MEDIA}:hover > [data-ss-ph]::after { color: rgb(var(--ig-primary-text)); text-decoration: underline; }

${ED} [data-ss-meta] {
  display: flex !important; flex-direction: row !important; align-items: center !important; justify-content: flex-start !important;
  padding: 6px 0 6px 70px !important; font-size: 12.5px; font-style: italic;
}
${ED} [data-ss-meta], ${ED} [data-ss-meta] * { color: var(--ss-comment, rgb(var(--ig-secondary-text))) !important; }
${ED} [data-ss-meta]::before { content: var(--ss-cmt, "// "); white-space: pre; }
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
[data-ss-tab] h2 { display: flex !important; align-items: baseline; }
[data-ss-tab] h2::after { content: var(--ss-ext, ""); color: var(--ss-comment, inherit); }
[data-ss-tab][data-ss-anonhdr]::after { content: attr(data-ss-alias) var(--ss-ext, ""); font-size: 13.5px; font-weight: 500; }

${COMPOSER} { border-top: 1px solid rgb(var(--ig-separator)) !important; }
${COMPOSER} div { border-radius: 3px !important; }
[data-ss-prompt]::before {
  content: "\\276F"; flex: none; margin-right: 10px; font-weight: 700; color: var(--ss-func, rgb(var(--ig-link)));
}
div[role="textbox"][contenteditable="true"] { font-family: ${SS.CODE_FONT} !important; }
`;

  /* ---------- Stealth mode ---------- */

  // One switch for texting in public: the code look, aliases, folded chat
  // list and a quiet page, plus an editor-like tab title, favicon and status
  // bar. Double Esc swaps everything for a fake code file and back.
  const STEALTH_FILES = {
    js: `// Retry a request with exponential backoff.
import { setTimeout as sleep } from "node:timers/promises";

const MAX_TRIES = 5;

export async function withRetry(task, { base = 200, factor = 2 } = {}) {
  let delay = base;
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    try {
      return await task(attempt);
    } catch (err) {
      if (attempt === MAX_TRIES || !isRetryable(err)) throw err;
      await sleep(delay);
      delay *= factor;
    }
  }
}

function isRetryable(err) {
  return err.code === "ECONNRESET" || err.status >= 500;
}`,
    ts: `// Retry a request with exponential backoff.
type Task<T> = (attempt: number) => Promise<T>;

const MAX_TRIES = 5;

export async function withRetry<T>(task: Task<T>, base = 200, factor = 2): Promise<T> {
  let delay = base;
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    try {
      return await task(attempt);
    } catch (err: any) {
      if (attempt === MAX_TRIES || !isRetryable(err)) throw err;
      await new Promise((r) => setTimeout(r, delay));
      delay *= factor;
    }
  }
  throw new Error("unreachable");
}

function isRetryable(err: { code?: string; status?: number }): boolean {
  return err.code === "ECONNRESET" || (err.status ?? 0) >= 500;
}`,
    py: `# Retry a request with exponential backoff.
import time
from typing import Callable, TypeVar

T = TypeVar("T")
MAX_TRIES = 5


def with_retry(task: Callable[[int], T], base: float = 0.2, factor: float = 2.0) -> T:
    delay = base
    for attempt in range(1, MAX_TRIES + 1):
        try:
            return task(attempt)
        except (ConnectionError, TimeoutError) as err:
            if attempt == MAX_TRIES:
                raise
            print(f"attempt {attempt} failed: {err}")
            time.sleep(delay)
            delay *= factor
    raise RuntimeError("unreachable")`,
    go: `// Retry a request with exponential backoff.
package retry

import (
	"errors"
	"time"
)

const maxTries = 5

func WithRetry(task func(attempt int) error, base time.Duration) error {
	delay := base
	var err error
	for attempt := 1; attempt <= maxTries; attempt++ {
		if err = task(attempt); err == nil {
			return nil
		}
		time.Sleep(delay)
		delay *= 2
	}
	return errors.Join(errors.New("retry: giving up"), err)
}`,
    rs: `// Retry a request with exponential backoff.
use std::{thread, time::Duration};

const MAX_TRIES: u32 = 5;

pub fn with_retry<T, E>(mut task: impl FnMut(u32) -> Result<T, E>) -> Result<T, E> {
    let mut delay = Duration::from_millis(200);
    let mut attempt = 1;
    loop {
        match task(attempt) {
            Ok(value) => return Ok(value),
            Err(err) if attempt == MAX_TRIES => return Err(err),
            Err(_) => {
                thread::sleep(delay);
                delay *= 2;
                attempt += 1;
            }
        }
    }
}`,
    c: `// Retry a request with exponential backoff.
#include <stdio.h>
#include <unistd.h>

#define MAX_TRIES 5

typedef int (*task_fn)(int attempt);

int with_retry(task_fn task, unsigned base_ms) {
    unsigned delay = base_ms;
    for (int attempt = 1; attempt <= MAX_TRIES; attempt++) {
        int rc = task(attempt);
        if (rc == 0) return 0;
        fprintf(stderr, "attempt %d failed: %d\\n", attempt, rc);
        usleep(delay * 1000);
        delay *= 2;
    }
    return -1;
}`,
    json: `{
  "name": "retry-client",
  "version": "2.3.1",
  "private": true,
  "retry": {
    "maxTries": 5,
    "baseDelayMs": 200,
    "factor": 2,
    "retryOn": ["ECONNRESET", "ETIMEDOUT", 502, 503, 504]
  },
  "scripts": {
    "build": "tsc -p .",
    "test": "node --test",
    "lint": "eslint src"
  },
  "dependencies": {},
  "devDependencies": {
    "typescript": "^5.4.0"
  }
}`,
  };
  const KEYWORDS = {
    js: "import export from const let async await function for return try catch if throw new",
    ts: "import export from const let async await function for return try catch if throw new type any number boolean string Promise",
    py: "import from def for in return try except as if raise while None True False print",
    go: "package import const func var for if return nil error",
    rs: "use const pub fn let mut loop match return if Ok Err impl",
    c: "include define typedef int unsigned for if return void char",
    json: "true false null",
  };
  const FAVICON_COLORS = { js: "#d7ba3c", ts: "#3178c6", py: "#3572a5", go: "#00add8", rs: "#c7543a", c: "#5c6bc0", json: "#a0a0a0" };
  const FAVICON_TEXT = { js: "JS", ts: "TS", py: "PY", go: "GO", rs: "RS", c: "C", json: "{}" };

  function esc(t) {
    return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  // Tiny highlighter: comments, strings, numbers and keywords.
  function highlight(code, lang) {
    const kw = new Set(KEYWORDS[lang].split(" "));
    const cmt = lang === "py" ? "#" : "//";
    const re = new RegExp(
      `(${cmt === "#" ? "#" : "\\/\\/"}.*$)|("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|\`[^\`]*\`)|(\\b\\d[\\d_.]*\\b)|([A-Za-z_][\\w]*)`,
      "gm"
    );
    let out = "";
    let last = 0;
    for (const m of code.matchAll(re)) {
      out += esc(code.slice(last, m.index));
      const [t, c, s, n, w] = m;
      if (c) out += `<span style="color:var(--ss-comment);font-style:italic">${esc(c)}</span>`;
      else if (s) out += `<span style="color:var(--ss-string)">${esc(s)}</span>`;
      else if (n) out += `<span style="color:var(--ss-func)">${esc(n)}</span>`;
      else if (kw.has(w)) out += `<span style="color:var(--ss-keyword)">${esc(w)}</span>`;
      else if (code[m.index + t.length] === "(") out += `<span style="color:var(--ss-func)">${esc(w)}</span>`;
      else out += esc(t);
      last = m.index + t.length;
    }
    return out + esc(code.slice(last));
  }

  const PANIC_ID = "socialskin-panic";
  const BAR_ID = "socialskin-stealthbar";
  let savedTitle = null;

  function stealthOn() {
    return !!(SS.declutterState && SS.declutterState().stealth);
  }
  function stealthLang() {
    const v = SS.declutterState().codeLang;
    return LANGS[v] ? v : "js";
  }
  function stealthFile() {
    const ext = LANGS[stealthLang()].ext;
    const path = location.pathname;
    return (path.startsWith("/direct/t/") ? "chat" : path.startsWith("/direct/") ? "inbox" : "main") + ext;
  }

  function faviconHref(lang) {
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="${FAVICON_COLORS[lang]}"/>` +
      `<text x="8" y="11.5" font-family="monospace" font-size="7.5" font-weight="700" text-anchor="middle" fill="#fff">${FAVICON_TEXT[lang]}</text></svg>`;
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }

  function applyStealthChrome() {
    const on = stealthOn();
    const icons = document.querySelectorAll('link[rel~="icon"]');
    if (!on) {
      if (savedTitle !== null) {
        document.title = savedTitle;
        savedTitle = null;
      }
      for (const l of icons) {
        if (l.hasAttribute("data-ss-href")) {
          l.href = l.getAttribute("data-ss-href");
          l.removeAttribute("data-ss-href");
        }
      }
      for (const id of [BAR_ID, PANIC_ID]) {
        const el = document.getElementById(id);
        if (el) el.remove();
      }
      return;
    }
    const lang = stealthLang();
    const file = stealthFile();
    const title = file + " — workspace";
    if (document.title !== title) {
      if (savedTitle === null || !document.title.endsWith("— workspace")) savedTitle = document.title;
      document.title = title;
    }
    const href = faviconHref(lang);
    for (const l of icons) {
      if (!l.hasAttribute("data-ss-href")) l.setAttribute("data-ss-href", l.getAttribute("href") || "");
      if (l.getAttribute("href") !== href) l.setAttribute("href", href);
    }
    if (!icons.length && document.head) {
      document.head.appendChild(Object.assign(document.createElement("link"), { rel: "icon", href }));
    }

    if (!document.body) return;
    let bar = document.getElementById(BAR_ID);
    if (!bar) {
      bar = document.createElement("div");
      bar.id = BAR_ID;
      bar.setAttribute("aria-hidden", "true");
    }
    if (!bar.isConnected) document.body.appendChild(bar);
    const lines = document.querySelectorAll("[data-ss-line]").length || 1;
    const text = `⎇ main|⊗ 0  ⚠ 0|Ln ${lines}, Col 1    Spaces: ${lang === "go" ? "Tab" : 4}    UTF-8    LF    ${LANGS[lang].label}`;
    if (bar.getAttribute("data-text") !== text) {
      bar.setAttribute("data-text", text);
      const [a, b, c] = text.split("|");
      bar.replaceChildren(
        Object.assign(document.createElement("span"), { textContent: a }),
        Object.assign(document.createElement("span"), { textContent: b }),
        Object.assign(document.createElement("span"), { textContent: c, className: "r" })
      );
    }
  }

  function togglePanic() {
    let cover = document.getElementById(PANIC_ID);
    if (cover) {
      cover.remove();
      return;
    }
    const lang = stealthLang();
    const code = STEALTH_FILES[lang];
    const file = "retry" + LANGS[lang].ext;
    cover = document.createElement("div");
    cover.id = PANIC_ID;
    cover.setAttribute("aria-hidden", "true");
    const nums = code.split("\n").map((_, i) => i + 1).join("\n");
    cover.innerHTML =
      `<div class="tabs"><span class="tab">${esc(file)}</span></div>` +
      `<div class="crumbs">src › ${esc(file)}</div>` +
      `<div class="body"><pre class="nums">${nums}</pre><pre class="code">${highlight(code, lang)}</pre></div>`;
    document.documentElement.appendChild(cover);
  }

  // Double Esc: panic screen on and off.
  let lastEsc = 0;
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || !stealthOn()) return;
      const now = Date.now();
      if (now - lastEsc < 450) {
        lastEsc = 0;
        e.preventDefault();
        e.stopPropagation();
        togglePanic();
      } else {
        lastEsc = now;
      }
    },
    true
  );
  // Instagram rewrites the title (unread counts and such): keep ours.
  setInterval(() => {
    if (stealthOn() || savedTitle !== null) applyStealthChrome();
  }, 1000);


  // Editor-style icons drawn over Instagram's own (CSS masks, so they keep
  // the page's text color and the buttons keep working). Keys are the
  // aria-labels Instagram puts on its <svg> icons; "^" marks a prefix match.
  const ICON_PATHS = {
    files: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
    extensions: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>',
    run: '<path d="M7 4.5v15l12-7.5z"/>',
    branch: '<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="7" r="2"/><path d="M6 7v10M18 9c0 5-12 3-12 8"/>',
    terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12 15h5"/>',
    newFile: '<path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z"/><path d="M13 3v6h6M12 12v6M9 15h6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
    eyeOff: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><path d="M4 4l16 16"/>',
    split: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
    preview: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 13h8M8 16h5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    braces: '<path d="M9 4C7 4 6 5 6 7v2c0 1.5-1 3-2 3 1 0 2 1.5 2 3v2c0 2 1 3 3 3M15 4c2 0 3 1 3 3v2c0 1.5 1 3 2 3-1 0-2 1.5-2 3v2c0 2-1 3-3 3"/>',
    record: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="#000"/>',
    clip: '<path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7-7L13 4.5a3.3 3.3 0 0 1 4.7 4.7l-7.8 7.8a1.7 1.7 0 0 1-2.4-2.4l7-7"/>',
    symbol: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
    comment: '<path d="M4 5h16v11H9l-5 4z"/>',
    reply: '<path d="M10 7 4 12l6 5M4 12h10a6 6 0 0 1 6 6v1"/>',
    more: '<circle cx="5" cy="12" r="1.4" fill="#000"/><circle cx="12" cy="12" r="1.4" fill="#000"/><circle cx="19" cy="12" r="1.4" fill="#000"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z"/>',
    starFilled: '<path fill="#000" d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z"/>',
    upload: '<path d="M12 15V3M7 8l5-5 5 5M5 13v6h14v-6"/>',
    bookmark: '<path d="M7 3h10v18l-5-4-5 4z"/>',
    bookmarkFilled: '<path fill="#000" d="M7 3h10v18l-5-4-5 4z"/>',
    sync: '<path d="M4 9h14l-3-3M20 15H6l3 3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    account: '<circle cx="12" cy="9" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
  };
  const ICON_FOR = {
    Home: "files",
    Search: "search",
    Explore: "extensions",
    Reels: "run",
    Messages: "branch",
    Messenger: "branch",
    Direct: "branch",
    Notifications: "terminal",
    "New post": "newFile",
    Create: "newFile",
    Settings: "gear",
    More: "gear",
    "New message": "edit",
    Muted: "eyeOff",
    "Audio call": "split",
    "Video call": "preview",
    "Conversation information": "info",
    "Choose an emoji": "braces",
    Emoji: "braces",
    "Voice Clip": "record",
    "Add Photo or Video": "clip",
    "Choose a GIF or sticker": "symbol",
    Like: "star",
    Unlike: "starFilled",
    Comment: "comment",
    Share: "upload",
    "Share Post": "upload",
    Repost: "sync",
    Verified: "check",
    Save: "bookmark",
    Remove: "bookmarkFilled",
    "More options": "more",
    Close: "",
    "^React to message from": "comment",
    "^Reply to message from": "reply",
    "^See more options for message": "more",
  };
  function iconUrl(paths, color) {
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" ` +
      `stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }
  let ICONS_CSS = "";
  for (const [label, key] of Object.entries(ICON_FOR)) {
    if (!key) continue;
    const sel = label.startsWith("^") ? `svg[aria-label^="${label.slice(1)}"]` : `svg[aria-label="${label}"]`;
    const url = iconUrl(ICON_PATHS[key], "#000");
    ICONS_CSS += `${sel} > * { display: none !important; }
${sel} { background-color: currentColor !important; -webkit-mask: ${url} center / 100% 100% no-repeat; mask: ${url} center / 100% 100% no-repeat; }
`;
  }
  // Profile pictures become a plain account glyph.
  ICONS_CSS += `img[alt*="profile picture" i] { content: ${iconUrl(ICON_PATHS.account, "#8a8f98")}; background: rgba(138, 143, 152, .15); }
`;
  const STEALTH_CSS = `
svg[aria-label="Instagram"] { display: none !important; }
#socialskin-statusbar { display: none !important; }
body { padding-bottom: 22px !important; }
#${BAR_ID} {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 2147483646;
  height: 22px; display: flex; align-items: center; gap: 18px; padding: 0 10px;
  background: var(--ss-statusbar, #007acc); color: var(--ss-statusbar-text, #fff);
  font: 12px/22px ${SS.CODE_FONT}; pointer-events: none; user-select: none; white-space: pre;
}
#${BAR_ID} .r { margin-left: auto; }
#${PANIC_ID} {
  position: fixed; inset: 0 0 22px 0; z-index: 2147483645; display: flex; flex-direction: column;
  background: var(--ss-editor-bg, #1e1e1e); color: var(--ss-editor-text, #d4d4d4);
  font: 13.5px/21px ${SS.CODE_FONT}; cursor: text;
}
#${PANIC_ID} .tabs { display: flex; background: var(--ss-editor-sidebar, #252526); border-bottom: 1px solid var(--ss-editor-border, #333); }
#${PANIC_ID} .tab { padding: 8px 18px; background: var(--ss-editor-bg, #1e1e1e); border-top: 2px solid var(--ss-keyword, #569cd6); font-size: 13px; }
#${PANIC_ID} .crumbs { padding: 4px 18px; font-size: 12px; opacity: .65; }
#${PANIC_ID} .body { display: flex; overflow: auto; flex: 1; padding-top: 4px; }
#${PANIC_ID} pre { margin: 0; font: inherit; tab-size: 4; }
#${PANIC_ID} .nums { width: 56px; padding-right: 22px; text-align: right; color: var(--ss-comment, #858585); opacity: .75; user-select: none; }
#${PANIC_ID} .code { flex: 1; }
${ICONS_CSS}`;
  const BLUR_CSS = `
body:has(> #${BAR_ID}) [data-ss-editor] [data-ss-line]:not(:hover) [role="article"] [role="presentation"] { filter: blur(3.5px); }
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
      {
        key: "stealth",
        label: "Stealth mode (double Esc: fake code screen)",
        default: false,
        group: "Stealth",
        css: STEALTH_CSS,
        // Turning it on switches these on too; turning it off puts them back.
        preset: (d) => ({
          codeEditor: true,
          dmCompact: true,
          codeNames: d.codeNames === "show" ? "alias" : d.codeNames,
          ads: true,
          suggested: true,
          stories: true,
          reels: true,
          counts: true,
          messagesBubble: true,
          metaLinks: true,
        }),
      },
      { key: "stealthBlur", label: "Blur messages until hover", default: true, group: "Stealth", css: BLUR_CSS },
      { key: "dmCompact", label: "Hide the chat list", default: false, group: "Direct messages", css: DM_LIST_CSS },
      { key: "codeEditor", label: "Code editor look for chats", default: false, group: "Direct messages", css: EDITOR_CSS },
      {
        key: "codeLang",
        label: "Language",
        default: "js",
        group: "Direct messages",
        choices: Object.entries(LANGS).map(([v, l]) => [v, l.label]),
      },
      { key: "codeNames", label: "Names (anonymizer)", default: "show", group: "Direct messages", choices: NAME_MODES },
    ],
    scan() {
      if (SS.isEnabled && !SS.isEnabled()) {
        // Switched off: undo what lives outside our stylesheets.
        const btn = document.getElementById(DM_BTN_ID);
        if (btn) btn.remove();
        const vars = document.getElementById(VARS_ID);
        if (vars) vars.remove();
        scanNames(null);
        applyStealthChrome();
        return;
      }
      scan();
      scanDirect();
      if (SS.declutterState && SS.declutterState().codeEditor) scanEditor();
      applyStealthChrome();
    },
  });
})();
