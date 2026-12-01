/* SocialSkin popup: theme grid, toggles, links. Paints itself in the selected theme. */
(function () {
  "use strict";
  const SS = globalThis.SocialSkin;
  const $ = (id) => document.getElementById(id);
  let settings = Object.assign({ declutterButton: true }, SS.DEFAULTS);

  function paint() {
    const c = SS.getTheme(settings.theme).colors;
    const s = document.documentElement.style;
    s.setProperty("--bg", c.bg);
    // Cards need to stand out from the page even when a theme's elevated color equals its background.
    s.setProperty("--elevated", c.elevated.toLowerCase() === c.bg.toLowerCase() ? c.sidebar : c.elevated);
    s.setProperty("--hover", c.hover);
    s.setProperty("--border", c.border);
    s.setProperty("--text", c.text);
    s.setProperty("--muted", c.textMuted);
    s.setProperty("--accent", c.accent);
    s.setProperty("--accent-text", c.accentText);
    document.body.classList.toggle("off", !settings.enabled);
    for (const btn of document.querySelectorAll(".theme")) {
      const on = btn.dataset.id === settings.theme;
      btn.setAttribute("aria-checked", String(on));
      btn.tabIndex = on ? 0 : -1;
    }
    $("enabled").checked = settings.enabled;
    $("codeFont").checked = settings.codeFont;
    $("statusBar").checked = settings.statusBar;
    $("declutterButton").checked = settings.declutterButton !== false;
  }

  function save(patch) {
    Object.assign(settings, patch);
    paint();
    chrome.storage.sync.set(patch);
  }

  function buildGrid() {
    const grid = $("themes");
    for (const id of SS.themeOrder) {
      const theme = SS.themes[id];
      const c = theme.colors;
      const btn = document.createElement("button");
      btn.className = "theme";
      btn.dataset.id = id;
      btn.setAttribute("role", "radio");
      btn.title = theme.credit || theme.name;
      const sw = document.createElement("span");
      sw.className = "swatches";
      for (const key of ["bg", "elevated", "accent", "link", "bubbleOut", "text"]) {
        const dot = document.createElement("span");
        dot.style.background = c[key];
        sw.appendChild(dot);
      }
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = theme.name;
      btn.append(sw, name);
      btn.addEventListener("click", () => save({ theme: id }));
      grid.appendChild(btn);
    }
    // Arrow keys move between themes, like a radio group.
    grid.addEventListener("keydown", (e) => {
      const ids = SS.themeOrder;
      const i = ids.indexOf(settings.theme);
      const step = { ArrowRight: 1, ArrowDown: 2, ArrowLeft: -1, ArrowUp: -2 }[e.key];
      if (step === undefined) return;
      e.preventDefault();
      const next = ids[(i + step + ids.length) % ids.length];
      save({ theme: next });
      grid.querySelector(`[data-id="${next}"]`).focus();
    });
  }

  function links() {
    const { DONATE_URL, REPO_URL } = SS.config;
    $("repo").href = REPO_URL;
    if (DONATE_URL && !DONATE_URL.includes("YOUR_NAME")) {
      $("donate").href = DONATE_URL;
      $("donate").hidden = false;
    }
  }

  buildGrid();
  links();
  for (const key of ["enabled", "codeFont", "statusBar", "declutterButton"]) {
    $(key).addEventListener("change", (e) => save({ [key]: e.target.checked }));
  }
  chrome.storage.sync.get(Object.assign({ declutterButton: true }, SS.DEFAULTS), (stored) => {
    settings = Object.assign({ declutterButton: true }, SS.DEFAULTS, stored);
    paint();
  });
  paint();
})();
