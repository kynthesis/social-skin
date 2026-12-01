/*
 * SocialSkin content script.
 * Finds the site for this hostname, reads settings and injects
 * <style id="socialskin-style">. Updates live when settings change.
 *
 * Scope scan: Meta's sites re-declare theme variables on classes lower in the
 * page (for example Instagram chat themes). A value set on <html> loses to
 * those, so we look through the page's stylesheets for rules that declare any
 * variable we override and add their selectors to our rule. Class names are
 * hashed and change between deploys, which is why this runs at runtime.
 */
(function () {
  "use strict";
  const SS = globalThis.SocialSkin;
  const site = SS.findSite(location.hostname);
  if (!site) return;

  let settings = Object.assign({}, SS.DEFAULTS);
  let scopeSelectors = [];
  let overridden = new Set();
  const rootSelectorSet = new Set(site.rootSelectors);

  /* ---------------- style element ---------------- */

  function styleEl() {
    let el = document.getElementById(SS.STYLE_ID);
    if (!el) {
      el = document.createElement("style");
      el.id = SS.STYLE_ID;
    }
    // Keep our sheet last so it wins ties. At document_start there is no
    // <head> yet, so fall back to <html>.
    const parent = document.head || document.documentElement;
    if (el.parentNode !== parent || el !== parent.lastElementChild) parent.appendChild(el);
    return el;
  }

  function render() {
    if (!settings.enabled) {
      const el = document.getElementById(SS.STYLE_ID);
      if (el) el.remove();
      renderStatusBar(null);
      return;
    }
    const theme = SS.getTheme(settings.theme);
    overridden = new Set(Object.keys(site.vars(theme.colors, theme)));
    const css = SS.buildCss(site, theme, settings, scopeSelectors);
    const el = styleEl();
    if (el.textContent !== css) el.textContent = css;
    renderStatusBar(theme);
  }

  /* ---------------- status bar ---------------- */

  function renderStatusBar(theme) {
    let bar = document.getElementById("socialskin-statusbar");
    if (!theme || !settings.statusBar) {
      if (bar) bar.remove();
      return;
    }
    if (!document.body) {
      document.addEventListener("DOMContentLoaded", () => renderStatusBar(SS.getTheme(settings.theme)), { once: true });
      return;
    }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "socialskin-statusbar";
      bar.setAttribute("aria-hidden", "true");
      document.body.appendChild(bar);
    }
    const left = document.createElement("span");
    left.textContent = "⎇ main";
    const mid = document.createElement("span");
    mid.textContent = "✓ 0 problems";
    const right = document.createElement("span");
    right.className = "ss-right";
    right.textContent = site.name + "  ·  UTF-8  ·  " + theme.name;
    bar.replaceChildren(left, mid, right);
  }

  /* ---------------- scope scan ---------------- */

  function collectRules(list, out) {
    for (const rule of list) {
      if (rule.selectorText !== undefined) out.push(rule);
      else if (rule.cssRules) collectRules(rule.cssRules, out); // @media, @supports, @layer
    }
  }

  // Split a selector list on top-level commas only, so ":is(.a, .b)" stays whole.
  function splitSelectors(text) {
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === "(" || ch === "[") depth++;
      else if (ch === ")" || ch === "]") depth--;
      else if (ch === "," && depth === 0) {
        parts.push(text.slice(start, i).trim());
        start = i + 1;
      }
    }
    parts.push(text.slice(start).trim());
    return parts.filter(Boolean);
  }

  // One invalid selector would drop our whole rule, so check each first.
  const validity = new Map();
  function isValidSelector(sel) {
    if (!validity.has(sel)) {
      let ok = false;
      try {
        document.createDocumentFragment().querySelector(sel);
        ok = true;
      } catch (e) {
        ok = false;
      }
      validity.set(sel, ok);
    }
    return validity.get(sel);
  }

  function scanScopes() {
    if (!settings.enabled) return false;
    const found = new Set();
    for (const sheet of document.styleSheets) {
      if (sheet.ownerNode && sheet.ownerNode.id === SS.STYLE_ID) continue;
      let rules;
      try {
        rules = sheet.cssRules;
      } catch (e) {
        continue; // cross-origin sheet without CORS
      }
      const flat = [];
      collectRules(rules, flat);
      for (const rule of flat) {
        const style = rule.style;
        if (!style || !style.length) continue;
        for (let i = 0; i < style.length; i++) {
          const prop = style[i];
          if (prop.charCodeAt(0) === 45 && prop.charCodeAt(1) === 45 && overridden.has(prop)) {
            for (const s of splitSelectors(rule.selectorText)) {
              // Root-level rules are already covered by rootSelectors.
              if (s !== ":root" && !rootSelectorSet.has(s) && isValidSelector(s)) found.add(s);
            }
            break;
          }
        }
      }
    }
    const next = Array.from(found).sort();
    if (next.join("|") === scopeSelectors.join("|")) return false;
    scopeSelectors = next;
    return true;
  }

  let scanTimer = 0;
  function scheduleScan(delay) {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(() => {
      if (scanScopes()) render();
    }, delay === undefined ? 250 : delay);
  }

  // Stylesheets arrive as <link>/<style> nodes in <head>, or grow by text appends.
  function isOurs(node) {
    const el = node.nodeType === 3 ? node.parentNode : node;
    return !!el && el.id === SS.STYLE_ID;
  }

  function onHeadMutations(mutations) {
    let relevant = false;
    for (const m of mutations) {
      if (isOurs(m.target)) continue;
      if (m.type === "characterData" || m.target.nodeName === "STYLE") relevant = true;
      for (const n of m.addedNodes) {
        if (n.nodeName === "STYLE" && !isOurs(n)) relevant = true;
        if (n.nodeName === "LINK") {
          relevant = true;
          n.addEventListener("load", () => scheduleScan(), { once: true });
        }
      }
    }
    if (relevant) {
      scheduleScan();
      // Something was appended after us: move our sheet back to the end.
      if (settings.enabled && document.getElementById(SS.STYLE_ID)) styleEl();
    }
  }

  let headObserved = false;
  function watchStyles() {
    const headObserver = new MutationObserver(onHeadMutations);
    const observeHead = () => {
      if (headObserved || !document.head) return;
      headObserved = true;
      headObserver.observe(document.head, { childList: true, subtree: true, characterData: true });
      if (settings.enabled && document.getElementById(SS.STYLE_ID)) styleEl();
    };
    observeHead();
    if (!headObserved) {
      const rootObserver = new MutationObserver(() => {
        observeHead();
        if (headObserved) rootObserver.disconnect();
      });
      rootObserver.observe(document.documentElement, { childList: true });
    }
  }

  // CSS-in-JS can also insertRule() without touching the DOM. A cheap
  // periodic check on rule counts catches that.
  let lastSignature = "";
  function ruleSignature() {
    let sig = document.styleSheets.length + ":";
    for (const sheet of document.styleSheets) {
      try {
        const rules = sheet.cssRules;
        let n = rules.length;
        for (const r of rules) if (r.cssRules) n += r.cssRules.length;
        sig += n + ",";
      } catch (e) {
        sig += "x,";
      }
    }
    return sig;
  }
  setInterval(() => {
    if (!settings.enabled || document.hidden) return;
    const sig = ruleSignature();
    if (sig !== lastSignature) {
      lastSignature = sig;
      scheduleScan(0);
    }
  }, 2000);

  /* ---------------- settings ---------------- */

  chrome.storage.sync.get(SS.DEFAULTS, (stored) => {
    settings = Object.assign({}, SS.DEFAULTS, stored);
    render();
    scheduleScan(0);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (key in SS.DEFAULTS) settings[key] = newValue === undefined ? SS.DEFAULTS[key] : newValue;
    }
    render();
    scheduleScan(0);
  });

  watchStyles();
  document.addEventListener("DOMContentLoaded", () => scheduleScan(0));
  window.addEventListener("load", () => scheduleScan(0));
})();
