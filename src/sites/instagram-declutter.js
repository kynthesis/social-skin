/*
 * Instagram declutter: a floating button with switches that hide distractions
 * (ads, suggestions, stories, Reels, counts, the Messages bubble, Meta links).
 *
 * Instagram's class names change every release, so elements are found by
 * stable hooks (links, aria-labels, short labels) and tagged with
 * data-ss-hide="<key>". CSS hides tagged elements while <html> carries
 * the matching ss-hide-<key> class. Settings live in chrome.storage.sync.
 */
(function () {
  "use strict";
  const SS = globalThis.SocialSkin;
  if (!/(^|\.)instagram\.com$/.test(location.hostname)) return;

  const ITEMS = [
    { key: "ads", label: "Ads and sponsored posts" },
    { key: "suggested", label: "Suggested accounts and posts" },
    { key: "stories", label: "Stories bar" },
    { key: "reels", label: "Reels" },
    { key: "counts", label: "Like and comment counts" },
    { key: "messagesBubble", label: "Floating Messages bubble" },
    { key: "metaLinks", label: "“Also from Meta” menu" },
  ];

  SS.DECLUTTER_DEFAULTS = {
    declutter: {
      ads: true,
      suggested: true,
      stories: false,
      reels: false,
      counts: false,
      messagesBubble: false,
      metaLinks: false,
    },
    declutterButton: true,
    declutterPos: null, // {right, bottom} in px once dragged
  };

  let state = JSON.parse(JSON.stringify(SS.DECLUTTER_DEFAULTS));

  /* ---------------- hiding ---------------- */

  const HIDE_CSS =
    ITEMS.map((i) => `html.ss-hide-${i.key} [data-ss-hide~="${i.key}"]`).join(",\n") +
    " { display: none !important; }";

  function ensureHideStyle() {
    if (document.getElementById("socialskin-declutter-style")) return;
    const el = document.createElement("style");
    el.id = "socialskin-declutter-style";
    el.textContent = HIDE_CSS;
    (document.head || document.documentElement).appendChild(el);
  }

  function applyClasses() {
    const root = document.documentElement;
    for (const { key } of ITEMS) root.classList.toggle("ss-hide-" + key, !!state.declutter[key]);
  }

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

  let scanQueued = false;
  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    setTimeout(() => {
      scanQueued = false;
      scan();
    }, 200);
  }

  /* ---------------- floating button + panel ---------------- */

  let host = null;
  let panelOpen = false;

  function palette() {
    const theme = SS.getTheme && SS.getTheme(SS.currentThemeId || SS.DEFAULTS.theme);
    const c = theme ? theme.colors : null;
    return c && SS.themingOn !== false
      ? { bg: c.elevated, text: c.text, muted: c.textMuted, border: c.border, accent: c.accent, accentText: c.accentText, hover: c.hover }
      : { bg: "#ffffff", text: "#0c1014", muted: "#6a717a", border: "#dbdfe4", accent: "#4a5df9", accentText: "#ffffff", hover: "#f3f5f7" };
  }

  function buildUi() {
    if (host || !document.body) return;
    host = document.createElement("div");
    host.id = "socialskin-declutter";
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
<style>
  :host { all: initial; position: fixed; z-index: 2147483645; right: 20px; bottom: 90px; }
  * { box-sizing: border-box; font: 13px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .fab {
    width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--border);
    background: var(--bg); color: var(--text); cursor: grab; display: grid; place-items: center;
    box-shadow: 0 4px 16px rgba(0,0,0,.25); touch-action: none; user-select: none;
  }
  .fab:hover { background: var(--hover); }
  .fab:focus-visible, button:focus-visible, input:focus-visible + .sw { outline: 2px solid var(--accent); outline-offset: 2px; }
  .fab.dragging { cursor: grabbing; }
  .badge {
    position: absolute; top: -2px; right: -2px; min-width: 18px; height: 18px; padding: 0 5px;
    border-radius: 9px; background: var(--accent); color: var(--accentText);
    font-size: 11px; font-weight: 600; line-height: 18px; text-align: center; pointer-events: none;
  }
  .panel {
    position: absolute; right: 0; bottom: 54px; width: 270px; padding: 10px;
    background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,.3);
  }
  .panel[hidden] { display: none; }
  :host(.top) .panel { bottom: auto; top: 54px; }
  :host(.left) .panel { right: auto; left: 0; }
  h2 { margin: 2px 6px 8px; font-size: 12px; font-weight: 600; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
  label.row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 6px; border-radius: 8px; cursor: pointer; }
  label.row:hover { background: var(--hover); }
  .switch { position: relative; flex: none; width: 32px; height: 18px; }
  .switch input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; }
  .sw { position: absolute; inset: 0; border-radius: 9px; background: var(--border); pointer-events: none; transition: background .15s; }
  .sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 12px; height: 12px; border-radius: 50%; background: var(--text); transition: transform .15s; }
  input:checked + .sw { background: var(--accent); }
  input:checked + .sw::after { transform: translateX(14px); background: var(--accentText); }
  .foot { display: flex; justify-content: space-between; margin-top: 6px; padding: 6px 6px 0; border-top: 1px solid var(--border); }
  .foot button { background: none; border: 0; padding: 4px 0; color: var(--muted); cursor: pointer; }
  .foot button:hover { color: var(--text); }
</style>
<div class="panel" role="dialog" aria-label="Hide distractions" hidden>
  <h2>Hide on Instagram</h2>
  <div class="list"></div>
  <div class="foot">
    <button type="button" class="all">Hide all</button>
    <button type="button" class="hidebtn" title="Bring it back from the SocialSkin toolbar popup">Hide this button</button>
  </div>
</div>
<button type="button" class="fab" aria-label="SocialSkin: hide distractions" aria-expanded="false" title="Hide distractions (drag to move)">
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
    <path d="M3 6h18M6 12h12M10 18h4"/>
  </svg>
  <span class="badge"></span>
</button>`;

    const list = shadow.querySelector(".list");
    for (const item of ITEMS) {
      const row = document.createElement("label");
      row.className = "row";
      const text = document.createElement("span");
      text.textContent = item.label;
      const sw = document.createElement("span");
      sw.className = "switch";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.dataset.key = item.key;
      input.addEventListener("change", () => {
        const next = Object.assign({}, state.declutter, { [item.key]: input.checked });
        save({ declutter: next });
      });
      const track = document.createElement("span");
      track.className = "sw";
      sw.append(input, track);
      row.append(text, sw);
      list.appendChild(row);
    }

    const fab = shadow.querySelector(".fab");
    const panel = shadow.querySelector(".panel");
    const setOpen = (open) => {
      panelOpen = open;
      panel.hidden = !open;
      fab.setAttribute("aria-expanded", String(open));
    };
    shadow.querySelector(".all").addEventListener("click", () => {
      const allOn = ITEMS.every((i) => state.declutter[i.key]);
      const next = {};
      for (const i of ITEMS) next[i.key] = !allOn;
      save({ declutter: next });
    });
    shadow.querySelector(".hidebtn").addEventListener("click", () => {
      setOpen(false);
      save({ declutterButton: false });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && panelOpen) {
        setOpen(false);
        fab.focus();
      }
    });
    document.addEventListener("pointerdown", (e) => {
      if (panelOpen && !e.composedPath().includes(host)) setOpen(false);
    });

    // Drag to move; a click without movement toggles the panel.
    let drag = null;
    fab.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const r = host.getBoundingClientRect();
      drag = { x: e.clientX, y: e.clientY, right: innerWidth - r.right, bottom: innerHeight - r.bottom, moved: false };
      fab.setPointerCapture(e.pointerId);
    });
    fab.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      fab.classList.add("dragging");
      placeAt({ right: drag.right - dx, bottom: drag.bottom - dy });
    });
    fab.addEventListener("pointerup", () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      fab.classList.remove("dragging");
      if (moved) {
        save({ declutterPos: { right: Math.round(parseFloat(host.style.right)), bottom: Math.round(parseFloat(host.style.bottom)) } });
      } else {
        setOpen(!panelOpen);
      }
    });
    fab.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setOpen(!panelOpen);
      }
    });
    addEventListener("resize", () => state.declutterPos && placeAt(state.declutterPos));

    document.body.appendChild(host);
    renderUi();
  }

  function placeAt(pos) {
    const right = Math.min(Math.max(8, pos.right), innerWidth - 52);
    const bottom = Math.min(Math.max(8, pos.bottom), innerHeight - 52);
    host.style.right = right + "px";
    host.style.bottom = bottom + "px";
    // Open the panel toward the side with more room.
    host.classList.toggle("top", bottom > innerHeight / 2);
    host.classList.toggle("left", right > innerWidth / 2);
  }

  function renderUi() {
    if (!state.declutterButton) {
      if (host) {
        host.remove();
        host = null;
        panelOpen = false;
      }
      return;
    }
    if (!host) return buildUi();
    const p = palette();
    for (const [k, v] of Object.entries(p)) host.style.setProperty("--" + k, v);
    const shadow = host.shadowRoot;
    for (const input of shadow.querySelectorAll("input[data-key]")) input.checked = !!state.declutter[input.dataset.key];
    const count = ITEMS.filter((i) => state.declutter[i.key]).length;
    const badge = shadow.querySelector(".badge");
    badge.textContent = count ? String(count) : "";
    badge.hidden = !count;
    shadow.querySelector(".all").textContent = count === ITEMS.length ? "Show all" : "Hide all";
    if (state.declutterPos) placeAt(state.declutterPos);
  }

  /* ---------------- settings ---------------- */

  function save(patch) {
    Object.assign(state, patch);
    applyClasses();
    renderUi();
    chrome.storage.sync.set(patch);
  }

  function load(stored) {
    state = {
      declutter: Object.assign({}, SS.DECLUTTER_DEFAULTS.declutter, stored.declutter || {}),
      declutterButton: stored.declutterButton !== undefined ? stored.declutterButton : true,
      declutterPos: stored.declutterPos || null,
    };
  }

  chrome.storage.sync.get(Object.assign({}, SS.DECLUTTER_DEFAULTS, { theme: SS.DEFAULTS.theme, enabled: true }), (stored) => {
    load(stored);
    SS.currentThemeId = stored.theme;
    SS.themingOn = stored.enabled;
    ensureHideStyle();
    applyClasses();
    const start = () => {
      renderUi();
      scan();
      new MutationObserver(queueScan).observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) start();
    else document.addEventListener("DOMContentLoaded", start, { once: true });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    if ("theme" in changes) SS.currentThemeId = changes.theme.newValue;
    if ("enabled" in changes) SS.themingOn = changes.enabled.newValue !== false;
    const stored = {};
    for (const k of Object.keys(SS.DECLUTTER_DEFAULTS)) stored[k] = k in changes ? changes[k].newValue : state[k];
    load(stored);
    applyClasses();
    renderUi();
  });
})();
