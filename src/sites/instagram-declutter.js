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

  /* ---------- Direct (DM) inbox: collapse avatars and previews ---------- */

  const DM_BTN_ID = "socialskin-dm-collapse";

  // The conversation list sits in the left column of /direct/ pages. Each row
  // is a [role=button] holding: avatar box, text column (name line + preview
  // line), and a status icon.
  function scanDirect() {
    if (!location.pathname.startsWith("/direct/")) return;
    for (const img of document.querySelectorAll('[role="button"] img')) {
      const row = img.closest('[role="button"]');
      const rb = row.getBoundingClientRect();
      if (rb.left > 560 || rb.height > 100) continue;
      if (rb.height < 56 && !row.querySelector('[data-ss-hide~="dmCompact"]')) continue;
      // Avatar box: the largest wrapper around the image that holds no text.
      let box = img;
      while (box.parentElement && box.parentElement !== row && !box.parentElement.textContent.trim()) box = box.parentElement;
      if (!box.parentElement || box.parentElement === row) continue;
      const textCol = box.nextElementSibling;
      if (!textCol || !textCol.textContent.trim()) continue;
      tag(box, "dmCompact");
      // Preview: the second of two stacked lines in the text column.
      for (const el of textCol.querySelectorAll("div")) {
        if (el.childElementCount !== 2) continue;
        const [a, b] = el.children;
        if (b.getBoundingClientRect().top >= a.getBoundingClientRect().bottom - 1) {
          tag(b, "dmCompact");
          break;
        }
      }
    }
    // Notes tray above the list: a <ul> of avatars in the left column.
    for (const ul of document.querySelectorAll("ul")) {
      const ub = ul.getBoundingClientRect();
      if (ub.left > 560 || !ul.querySelector("img") || ul.closest('[role="button"]')) continue;
      if (!ul.querySelector("li")) continue;
      let tray = ul;
      while (
        tray.parentElement &&
        tray.parentElement.getBoundingClientRect().height < 200 &&
        !tray.parentElement.querySelector("h1, input")
      ) {
        tray = tray.parentElement;
      }
      tag(tray, "dmCompact");
    }
    placeDmButton();
  }

  function placeDmButton() {
    const h1 = [...document.querySelectorAll("h1")].find((h) => h.getBoundingClientRect().left < 560 && h.offsetParent);
    let btn = document.getElementById(DM_BTN_ID);
    if (!h1) return;
    if (!btn) {
      btn = document.createElement("button");
      btn.id = DM_BTN_ID;
      btn.type = "button";
      btn.style.cssText =
        "all:unset;display:inline-grid;place-items:center;width:28px;height:28px;margin:0 auto 0 6px;" +
        "border-radius:50%;cursor:pointer;color:inherit;vertical-align:middle;";
      btn.addEventListener("mouseenter", () => (btn.style.background = "rgba(127,127,127,.18)"));
      btn.addEventListener("mouseleave", () => (btn.style.background = "transparent"));
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        SS.setDeclutter("dmCompact", !SS.declutterState().dmCompact);
      });
    }
    if (btn.previousElementSibling !== h1) h1.insertAdjacentElement("afterend", btn);
    const collapsed = !!SS.declutterState().dmCompact;
    const label = collapsed ? "Show avatars and message previews" : "Hide avatars and message previews";
    if (btn.getAttribute("aria-label") !== label) {
      btn.setAttribute("aria-label", label);
      btn.title = label;
      btn.setAttribute("aria-pressed", String(collapsed));
      btn.innerHTML = collapsed
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="6" r="2"/><path d="M10 6h10M10 9h6"/><circle cx="5" cy="16" r="2"/><path d="M10 16h10M10 19h6"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    }
  }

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
      { key: "dmCompact", label: "Avatars and previews in DMs", default: false },
    ],
    scan() {
      scan();
      scanDirect();
    },
  });
})();
