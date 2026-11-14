// Runs in the page (MAIN world) right after eruda.js.
// eruda and its luna components embed their icon fonts as data: URLs in
// @font-face rules, which pages with a strict `font-src` CSP block (e.g. MDN), so
// every icon is missing. Fonts created from binary data with the FontFace API
// aren't fetched, so CSP doesn't apply: register the same fonts that way.
(() => {
    const isIconFont = (family) => /^["']?(eruda|luna-[\w-]+)-icon["']?$/.test(family);

    // The same fonts are declared both in <head> and in eruda's shadow root
    const added = new Set();

    const addFont = (rule) => {
        const family = rule.style.getPropertyValue("font-family");
        if (!isIconFont(family) || added.has(family)) return;
        const base64 = /url\(["']?data:[^,]*;base64,([^"')]+)/.exec(rule.style.getPropertyValue("src"))?.[1];
        if (!base64) return;
        const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const font = new FontFace(family.replace(/["']/g, ""), data, {
            style: rule.style.getPropertyValue("font-style") || "normal",
            weight: rule.style.getPropertyValue("font-weight") || "normal",
        });
        document.fonts.add(font);
        added.add(family);
    };

    const addFonts = (sheets) => {
        for (const sheet of sheets) {
            // Only eruda's own <style> elements
            if (!(sheet.ownerNode instanceof HTMLStyleElement)) continue;
            try {
                for (const rule of sheet.cssRules) {
                    if (rule instanceof CSSFontFaceRule) addFont(rule);
                }
            } catch (err) {
                console.warn("[Mobile DevTools] Can't load an eruda icon font:", err);
            }
        }
    };

    // The @font-face rules are added by eruda.init() (by popup.js, or by
    // early_eruda.js at page start), in <head> and in eruda's shadow root
    const init = eruda.init;
    eruda.init = function (...args) {
        eruda.init = init;
        const result = init.apply(this, args);
        addFonts(document.styleSheets);
        if (eruda._shadowRoot) addFonts(eruda._shadowRoot.styleSheets);
        return result;
    };
})();
