/*
 * Instagram "hide distractions" rules, shown in the floating SocialSkin panel
 * (src/panel.js).
 *
 * Instagram's class names change every release, so elements are found by
 * stable hooks (links, aria-labels, short labels) and tagged with
 * data-ss-hide="<key>". panel.js hides tagged elements while <html> carries
 * the matching ss-hide-<key> class.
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
    ],
    scan,
  });
})();
