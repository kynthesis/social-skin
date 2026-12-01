/*
 * SocialSkin core: theme/site registries, default settings, color helpers and
 * the CSS shared by every site (scrollbars, selection, code font, status bar).
 *
 * Loaded first in both the content script and the popup. Everything hangs off
 * one global, `SocialSkin`, so theme and site files can register themselves.
 */
(function () {
  "use strict";

  const SS = (globalThis.SocialSkin = globalThis.SocialSkin || {});

  SS.STYLE_ID = "socialskin-style";

  SS.DEFAULTS = {
    enabled: true,
    theme: "dracula",
    codeFont: false,
    statusBar: false,
    floatingButton: true, // on-page SocialSkin button (src/panel.js)
  };

  // Every theme must define these color keys.
  SS.COLOR_KEYS = [
    "bg", "sidebar", "elevated", "hover", "border", "input",
    "text", "textMuted", "accent", "accentText", "link", "danger",
    "bubbleOut", "bubbleOutText", "bubbleIn", "bubbleInText",
    "statusBar", "statusBarText",
  ];

  /* ---------------------------------------------------------------- *
   * Registries
   * ---------------------------------------------------------------- */

  SS.themes = SS.themes || {};
  SS.themeOrder = SS.themeOrder || [];
  SS.sites = SS.sites || [];

  SS.registerTheme = function (theme) {
    const missing = SS.COLOR_KEYS.filter((k) => !theme.colors || !theme.colors[k]);
    if (missing.length) {
      console.warn("[SocialSkin] theme", theme.id, "is missing colors:", missing.join(", "));
      return;
    }
    if (!SS.themes[theme.id]) SS.themeOrder.push(theme.id);
    SS.themes[theme.id] = theme;
  };

  SS.registerSite = function (site) {
    SS.sites.push(site);
  };

  // "Hide distractions" rules per site, shown in the floating panel.
  SS.declutters = SS.declutters || [];
  SS.registerDeclutter = function (def) {
    SS.declutters.push(def);
  };

  SS.getTheme = function (id) {
    return SS.themes[id] || SS.themes[SS.DEFAULTS.theme] || SS.themes[SS.themeOrder[0]];
  };

  SS.findSite = function (hostname) {
    return SS.sites.find((site) =>
      site.hosts.some((h) => hostname === h || hostname.endsWith("." + h))
    );
  };

  /* ---------------------------------------------------------------- *
   * Color helpers
   * ---------------------------------------------------------------- */

  function parseHex(hex) {
    let h = String(hex).trim().replace(/^#/, "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function toHex(rgb) {
    return "#" + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");
  }

  SS.color = {
    parseHex,
    toHex,
    // "r, g, b" triplet, the format Instagram's --ig-* variables use.
    triplet(hex) {
      return parseHex(hex).join(", ");
    },
    rgba(hex, a) {
      return "rgba(" + parseHex(hex).join(", ") + ", " + a + ")";
    },
    // Mix a toward b by t (0..1).
    mix(a, b, t) {
      const x = parseHex(a);
      const y = parseHex(b);
      return toHex(x.map((v, i) => v + (y[i] - v) * t));
    },
    luminance(hex) {
      const [r, g, b] = parseHex(hex).map((v) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    },
  };

  /* ---------------------------------------------------------------- *
   * CSS generation
   * ---------------------------------------------------------------- */

  SS.declarations = function (vars) {
    return Object.entries(vars)
      .map(([name, value]) => "  " + name + ": " + value + " !important;")
      .join("\n");
  };

  SS.CODE_FONT =
    '"JetBrains Mono", "Fira Code", "Cascadia Code", "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

  // Syntax colors for code-styled views. Themes may leave them out.
  SS.syntax = function (theme) {
    const c = theme.colors;
    return Object.assign(
      {
        keyword: c.accent,
        property: c.link,
        string: c.text,
        func: c.link,
        comment: c.textMuted,
        punct: c.text,
        lineHighlight: c.hover,
      },
      theme.syntax || {}
    );
  };

  SS.sharedCss = function (theme, settings) {
    const c = theme.colors;
    const syn = SS.syntax(theme);
    let css = `
html {
  --ss-keyword: ${syn.keyword}; --ss-property: ${syn.property}; --ss-string: ${syn.string};
  --ss-func: ${syn.func}; --ss-comment: ${syn.comment}; --ss-punct: ${syn.punct};
  --ss-line-highlight: ${syn.lineHighlight};
  --ss-statusbar: ${c.statusBar}; --ss-statusbar-text: ${c.statusBarText}; --ss-editor-bg: ${c.bg};
  --ss-editor-text: ${c.text}; --ss-editor-sidebar: ${c.sidebar}; --ss-editor-border: ${c.border};
  color-scheme: ${theme.type === "light" ? "light" : "dark"} !important;
  scrollbar-color: ${c.border} ${c.bg};
}
::selection {
  background: ${SS.color.rgba(c.accent, 0.35)} !important;
}
::-webkit-scrollbar { width: 10px; height: 10px; background: ${c.bg}; }
::-webkit-scrollbar-thumb { background: ${c.border}; border-radius: 5px; border: 2px solid ${c.bg}; }
::-webkit-scrollbar-thumb:hover { background: ${c.textMuted}; }
::-webkit-scrollbar-corner { background: ${c.bg}; }
`;
    if (settings.codeFont) {
      css += `
html, body, input, textarea, button, select,
body *:not(svg):not(path):not([class*="icon" i]):not([data-visualcompletion="css-img"]) {
  font-family: ${SS.CODE_FONT} !important;
  letter-spacing: 0 !important;
}
`;
    }
    if (settings.statusBar) {
      css += `
#socialskin-statusbar {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 2147483646;
  height: 22px; display: flex; align-items: center; gap: 16px; padding: 0 10px;
  background: ${c.statusBar}; color: ${c.statusBarText};
  font: 12px/22px ${SS.CODE_FONT};
  pointer-events: none; user-select: none;
}
#socialskin-statusbar span { white-space: nowrap; }
#socialskin-statusbar .ss-right { margin-left: auto; }
body { padding-bottom: 22px !important; }
`;
    }
    return css;
  };

  /*
   * Build the full stylesheet for a site.
   * scopeSelectors: extra selectors found at runtime (theme classes that
   * re-declare the variables we override lower in the tree). See content.js.
   */
  SS.buildCss = function (site, theme, settings, scopeSelectors) {
    const vars = site.vars(theme.colors, theme);
    const selectors = site.rootSelectors.concat(scopeSelectors || []);
    let css = selectors.join(",\n") + " {\n" + SS.declarations(vars) + "\n}\n";
    css += SS.sharedCss(theme, settings);
    if (site.css) css += site.css(theme.colors, theme);
    return css;
  };
})();
