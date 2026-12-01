/*
 * Floating SocialSkin button: an on-page settings panel with the same
 * controls as the toolbar popup (on/off, theme, code font, status bar) plus
 * the site's "hide distractions" switches (registered with
 * SocialSkin.registerDeclutter, e.g. src/sites/instagram-declutter.js).
 *
 * The UI lives in a shadow root so the site's CSS can't touch it. The button
 * can be dragged; its position and every setting live in chrome.storage.sync,
 * so the popup, the panel and all open tabs stay in sync.
 */
(function () {
  "use strict";
  const SS = globalThis.SocialSkin;
  const site = SS.findSite(location.hostname);
  if (!site) return;
  const declutter = SS.declutters.find((d) => d.site === site.id) || null;

  const HOST_ID = "socialskin-panel";
  const HIDE_STYLE_ID = "socialskin-hide-style";

  const declutterDefaults = {};
  // Switches store true/false; items with "choices" store the chosen value.
  if (declutter) for (const item of declutter.items) declutterDefaults[item.key] = item.choices ? item.default : !!item.default;

  // Storage defaults. (No null values: storage.get ignores them.)
  const STORAGE_DEFAULTS = Object.assign({}, SS.DEFAULTS, { declutter: declutterDefaults, panelPos: {}, presetPrev: {} });

  let settings = JSON.parse(JSON.stringify(STORAGE_DEFAULTS));
  let host = null;
  let open = false;

  /* ---------------- hide distractions ---------------- */

  // Hide rules live in our own <style>, listing only the switches that are on.
  // (Not classes on <html>: the site's own scripts rewrite <html class>.)
  function applyHide() {
    if (!declutter) return;
    let style = document.getElementById(HIDE_STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = HIDE_STYLE_ID;
    }
    if (!style.isConnected) (document.head || document.documentElement).appendChild(style);
    const state = effectiveDeclutter();
    const on = declutter.items.filter((i) => !i.choices && state[i.key]);
    const hides = on.filter((i) => !i.css);
    let css = hides.length
      ? hides.map((i) => `[data-ss-hide~="${i.key}"]`).join(",\n") + " { display: none !important; }\n"
      : "";
    // Items with their own CSS (restyles rather than hides) add it while on.
    for (const i of on) if (i.css) css += i.css;
    if (style.textContent !== css) style.textContent = css;
  }

  // Used by site rules that add their own on-page controls (e.g. the DM header button).
  // With SocialSkin switched off, every site rule reads as off, so the page
  // goes back to normal without a reload (the stored choices are kept).
  const ALL_OFF = {};
  function effectiveDeclutter() {
    return settings.enabled ? settings.declutter : ALL_OFF;
  }
  SS.declutterState = effectiveDeclutter;
  SS.isEnabled = () => !!settings.enabled;
  SS.setDeclutter = (key, value) => save({ declutter: Object.assign({}, settings.declutter, { [key]: value }) });

  let scanQueued = false;
  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    setTimeout(() => {
      scanQueued = false;
      if (declutter) declutter.scan();
      applyHide();
      // Some sites rebuild the page; put the button back if it was removed.
      if (host && !host.isConnected) document.documentElement.appendChild(host);
    }, 200);
  }

  /* ---------------- panel UI ---------------- */

  const LOGO =
    '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">' +
    '<rect x="5" y="4.5" width="12" height="2.6" rx="1.3" fill="#bd93f9"/>' +
    '<rect x="7" y="9" width="12" height="2.6" rx="1.3" fill="#ff79c6"/>' +
    '<rect x="5" y="13.5" width="12" height="2.6" rx="1.3" fill="#8be9fd"/>' +
    '<rect x="7" y="18" width="12" height="2.6" rx="1.3" fill="#50fa7b"/></svg>';

  const CSS = `
:host { all: initial; position: fixed; z-index: 2147483645; right: 20px; bottom: 96px; }
* { box-sizing: border-box; font: 13px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.fab {
  position: relative; width: 46px; height: 46px; border-radius: 50%;
  border: 1px solid var(--border); background: var(--bg); color: var(--text);
  display: grid; place-items: center; cursor: grab; touch-action: none; user-select: none;
  box-shadow: 0 4px 16px rgba(0,0,0,.28);
}
.fab:hover { background: var(--hover); }
.fab.dragging { cursor: grabbing; }
.fab:focus-visible, button:focus-visible, .theme:focus-visible, input:focus-visible + .sw { outline: 2px solid var(--accent); outline-offset: 2px; }
.panel {
  position: absolute; right: 0; bottom: 56px; width: 300px; max-height: min(560px, calc(100vh - 90px)); overflow: auto;
  background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 14px;
  box-shadow: 0 10px 36px rgba(0,0,0,.32); scrollbar-width: thin; scrollbar-color: var(--border) transparent;
}
.panel[hidden] { display: none; }
:host(.top) .panel { bottom: auto; top: 56px; }
:host(.left) .panel { right: auto; left: 0; }
header { display: flex; align-items: center; gap: 8px; padding: 12px 12px 10px; border-bottom: 1px solid var(--border); }
header h1 { flex: 1; margin: 0; font-size: 15px; font-weight: 600; }
section { padding: 10px 12px; }
section + section { border-top: 1px solid var(--border); }
h2 { margin: 0 0 8px; font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
.off .themes, .off .opts { opacity: .45; pointer-events: none; }
.themes { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }
.theme {
  display: flex; flex-direction: column; gap: 5px; padding: 6px; text-align: left; cursor: pointer;
  background: var(--card); color: var(--text); border: 2px solid transparent; border-radius: 8px;
}
.theme:hover { background: var(--hover); }
.theme[aria-checked="true"] { border-color: var(--accent); }
.swatches { display: flex; height: 12px; border-radius: 3px; overflow: hidden; box-shadow: 0 0 0 1px var(--border); }
.swatches span { flex: 1; }
.theme .name { font-size: 12px; }
label.row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 4px; border-radius: 8px; cursor: pointer; }
label.row:hover { background: var(--hover); }
.switch { position: relative; flex: none; width: 32px; height: 18px; }
.switch input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; }
.sw { position: absolute; inset: 0; border-radius: 9px; background: var(--border); pointer-events: none; transition: background .15s; }
.sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 12px; height: 12px; border-radius: 50%; background: var(--text); transition: transform .15s; }
input:checked + .sw { background: var(--accent); }
input:checked + .sw::after { transform: translateX(14px); background: var(--accentText); }
select {
  flex: none; max-width: 140px; padding: 3px 6px; font: inherit; font-size: 12px; cursor: pointer;
  color: var(--text); background: var(--card); border: 1px solid var(--border); border-radius: 6px;
}
.h2row { display: flex; align-items: baseline; justify-content: space-between; }
.link { background: none; border: 0; padding: 0; color: var(--muted); cursor: pointer; font-size: 12px; }
.link:hover { color: var(--text); }
footer { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px 10px; border-top: 1px solid var(--border); }
footer :only-child { margin-left: auto; }
.sponsor { text-decoration: none; color: #db61a2; font-weight: 600; }
.sponsor:hover { color: #db61a2; text-decoration: underline; }
`;

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "text") node.textContent = v;
      else if (k === "html") node.innerHTML = v;
      else node.setAttribute(k, v);
    }
    for (const c of children || []) node.appendChild(c);
    return node;
  }

  function switchRow(label, checked, onChange, dataKey) {
    const input = el("input", { type: "checkbox" });
    if (dataKey) input.dataset.key = dataKey;
    input.checked = checked;
    input.addEventListener("change", () => onChange(input.checked));
    return el("label", { class: "row" }, [
      el("span", { text: label }),
      el("span", { class: "switch" }, [input, el("span", { class: "sw" })]),
    ]);
  }

  function selectRow(label, choices, value, onChange, dataKey) {
    const select = el("select", { "data-key": dataKey }, choices.map(([v, text]) => el("option", { value: v, text })));
    select.value = value;
    select.addEventListener("change", () => onChange(select.value));
    return el("label", { class: "row" }, [el("span", { text: label }), select]);
  }

  function build() {
    host = el("div", { id: HOST_ID });
    const shadow = host.attachShadow({ mode: "open" });
    shadow.appendChild(el("style", { text: CSS }));

    const panel = el("div", { class: "panel", role: "dialog", "aria-label": "SocialSkin settings", hidden: "" });

    // Header: name + master switch.
    const master = el("input", { type: "checkbox", "aria-label": "Turn theming on or off", "data-key": "enabled" });
    master.addEventListener("change", () => save({ enabled: master.checked }));
    panel.appendChild(
      el("header", {}, [
        el("span", { html: LOGO }),
        el("h1", { text: "SocialSkin" }),
        el("span", { class: "switch" }, [master, el("span", { class: "sw" })]),
      ])
    );

    // Themes.
    const grid = el("div", { class: "themes", role: "radiogroup", "aria-label": "Theme" });
    for (const id of SS.themeOrder) {
      const theme = SS.themes[id];
      const sw = el("span", { class: "swatches" });
      for (const key of ["bg", "elevated", "accent", "link", "bubbleOut", "text"]) {
        const dot = el("span");
        dot.style.background = theme.colors[key];
        sw.appendChild(dot);
      }
      const btn = el("button", { type: "button", class: "theme", role: "radio", "data-id": id, title: theme.credit || theme.name }, [
        sw,
        el("span", { class: "name", text: theme.name }),
      ]);
      btn.addEventListener("click", () => save({ theme: id }));
      grid.appendChild(btn);
    }
    grid.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowDown: 2, ArrowLeft: -1, ArrowUp: -2 }[e.key];
      if (step === undefined) return;
      e.preventDefault();
      const ids = SS.themeOrder;
      const next = ids[(ids.indexOf(settings.theme) + step + ids.length) % ids.length];
      save({ theme: next });
      grid.querySelector(`[data-id="${next}"]`).focus();
    });
    panel.appendChild(el("section", { class: "themes-section" }, [el("h2", { text: "Theme" }), grid]));

    // Options.
    panel.appendChild(
      el("section", { class: "opts" }, [
        switchRow("Code font", settings.codeFont, (v) => save({ codeFont: v }), "codeFont"),
        switchRow("Status bar", settings.statusBar, (v) => save({ statusBar: v }), "statusBar"),
      ])
    );

    // Hide distractions.
    if (declutter) {
      const all = el("button", { type: "button", class: "link all" });
      all.addEventListener("click", () => {
        const main = declutter.items.filter((i) => !i.group);
        const allOn = main.every((i) => settings.declutter[i.key]);
        const next = Object.assign({}, settings.declutter);
        for (const i of main) next[i.key] = !allOn;
        save({ declutter: next });
      });
      // Items with a preset (stealth mode) switch other items too, and put
      // them back as they were when turned off.
      const setItem = (key, v) => {
        const item = declutter.items.find((i) => i.key === key);
        const next = Object.assign({}, settings.declutter, { [key]: v });
        const patch = { declutter: next };
        if (item && item.preset) {
          if (v) {
            const over = item.preset(settings.declutter);
            const prev = {};
            for (const k of Object.keys(over)) prev[k] = settings.declutter[k];
            patch.presetPrev = Object.assign({}, settings.presetPrev, { [key]: prev });
            Object.assign(next, over);
          } else {
            const prev = settings.presetPrev[key];
            if (prev) for (const [k, val] of Object.entries(prev)) if (val !== undefined) next[k] = val;
          }
        }
        save(patch);
      };
      const row = (item) =>
        item.choices
          ? selectRow(item.label, item.choices, settings.declutter[item.key], (v) => setItem(item.key, v), "hide:" + item.key)
          : switchRow(item.label, !!settings.declutter[item.key], (v) => setItem(item.key, v), "hide:" + item.key);
      const main = declutter.items.filter((i) => !i.group);
      panel.appendChild(
        el("section", {}, [el("div", { class: "h2row" }, [el("h2", { text: declutter.title }), all])].concat(main.map(row)))
      );
      // Extra groups (e.g. "Direct messages") get their own section.
      const groups = [...new Set(declutter.items.filter((i) => i.group).map((i) => i.group))];
      for (const g of groups) {
        panel.appendChild(
          el("section", {}, [el("h2", { text: g })].concat(declutter.items.filter((i) => i.group === g).map(row)))
        );
      }
    }

    // Footer.
    const hideBtn = el("button", { type: "button", class: "link", text: "Hide this button", title: "Bring it back from the SocialSkin toolbar popup" });
    hideBtn.addEventListener("click", () => save({ floatingButton: false }));
    const footer = el("footer", {}, [hideBtn]);
    const donate = SS.config && SS.config.DONATE_URL;
    if (donate && !donate.includes("YOUR_NAME")) {
      // A plain link: no embedded frames or remote content in the page.
      footer.insertBefore(
        el("a", { class: "link sponsor", href: donate, target: "_blank", rel: "noopener noreferrer", text: "\u2665 Sponsor" }),
        hideBtn
      );
    }
    panel.appendChild(footer);

    const fab = el("button", { type: "button", class: "fab", "aria-label": "SocialSkin settings", "aria-expanded": "false", title: "SocialSkin (drag to move)", html: LOGO });
    shadow.append(panel, fab);

    const setOpen = (value) => {
      open = value;
      panel.hidden = !value;
      fab.setAttribute("aria-expanded", String(value));
    };
    host._setOpen = setOpen;

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && open) {
        setOpen(false);
        fab.focus();
      }
    });
    document.addEventListener("pointerdown", (e) => {
      if (open && host && !e.composedPath().includes(host)) setOpen(false);
    });

    // Drag to move; a press without movement toggles the panel.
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
      if (moved) save({ panelPos: { right: Math.round(parseFloat(host.style.right)), bottom: Math.round(parseFloat(host.style.bottom)) } });
      else setOpen(!open);
    });
    fab.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setOpen(!open);
      }
    });
    addEventListener("resize", () => settings.panelPos.right !== undefined && placeAt(settings.panelPos));

    // Attach to <html>, not <body>, so page scripts that rebuild <body> leave it alone.
    document.documentElement.appendChild(host);
  }

  function placeAt(pos) {
    const right = Math.min(Math.max(8, pos.right), innerWidth - 54);
    const bottom = Math.min(Math.max(8, pos.bottom), innerHeight - 54);
    host.style.right = right + "px";
    host.style.bottom = bottom + "px";
    host.classList.toggle("top", bottom > innerHeight / 2);
    host.classList.toggle("left", right > innerWidth / 2);
  }

  function render() {
    if (!settings.floatingButton) {
      if (host) host.remove();
      host = null;
      open = false;
      return;
    }
    if (!host) build();
    const theme = SS.getTheme(settings.theme);
    const c = theme.colors;
    // Paint in the selected theme; Instagram-like neutrals while theming is off.
    const p = settings.enabled
      ? { bg: c.elevated, card: c.elevated === c.bg ? c.sidebar : c.bg, text: c.text, muted: c.textMuted, border: c.border, accent: c.accent, accentText: c.accentText, hover: c.hover }
      : { bg: "#ffffff", card: "#f3f5f7", text: "#0c1014", muted: "#6a717a", border: "#dbdfe4", accent: "#4a5df9", accentText: "#ffffff", hover: "#eceff2" };
    for (const [k, v] of Object.entries(p)) host.style.setProperty("--" + k, v);

    const shadow = host.shadowRoot;
    shadow.querySelector(".panel").classList.toggle("off", !settings.enabled);
    for (const select of shadow.querySelectorAll("select[data-key]")) {
      const v = settings.declutter[select.dataset.key.slice(5)];
      if (select.value !== v) select.value = v;
    }
    for (const input of shadow.querySelectorAll("input[data-key]")) {
      const key = input.dataset.key;
      input.checked = key.startsWith("hide:") ? !!settings.declutter[key.slice(5)] : !!settings[key];
    }
    for (const btn of shadow.querySelectorAll(".theme")) {
      const on = btn.dataset.id === settings.theme;
      btn.setAttribute("aria-checked", String(on));
      btn.tabIndex = on ? 0 : -1;
    }
    if (declutter) {
      const allOn = declutter.items.filter((i) => !i.group).every((i) => settings.declutter[i.key]);
      shadow.querySelector(".all").textContent = allOn ? "Show all" : "Hide all";
    }
    if (settings.panelPos.right !== undefined) placeAt(settings.panelPos);
  }

  /* ---------------- settings ---------------- */

  function normalize(stored) {
    const s = Object.assign({}, STORAGE_DEFAULTS);
    for (const [k, v] of Object.entries(stored)) if (v !== undefined) s[k] = v;
    s.declutter = Object.assign({}, declutterDefaults, stored.declutter || {});
    s.panelPos = stored.panelPos || {};
    s.presetPrev = stored.presetPrev || {};
    return s;
  }

  // Our own writes come back through storage.onChanged a moment later. Skip
  // those echoes so quick clicks don't flip the panel back to an old state.
  const pending = new Map();

  function save(patch) {
    settings = normalize(Object.assign({}, settings, patch));
    applyHide();
    render();
    queueScan();
    for (const [k, v] of Object.entries(patch)) {
      const list = pending.get(k) || [];
      list.push(JSON.stringify(v));
      pending.set(k, list);
    }
    chrome.storage.sync.set(patch);
  }

  chrome.storage.sync.get(STORAGE_DEFAULTS, (stored) => {
    settings = normalize(stored);
    applyHide();
    const start = () => {
      render();
      if (declutter) declutter.scan();
      new MutationObserver(queueScan).observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) start();
    else document.addEventListener("DOMContentLoaded", start, { once: true });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    const patch = {};
    for (const [key, { newValue }] of Object.entries(changes)) {
      const list = pending.get(key);
      const i = list ? list.indexOf(JSON.stringify(newValue)) : -1;
      if (i !== -1) {
        list.splice(0, i + 1);
        continue;
      }
      patch[key] = newValue;
    }
    if (!Object.keys(patch).length) return;
    settings = normalize(Object.assign({}, settings, patch));
    applyHide();
    render();
    queueScan();
  });
})();
