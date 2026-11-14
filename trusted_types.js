// Runs in the page (MAIN world) before eruda.js.
// Pages enforcing Trusted Types (`require-trusted-types-for 'script'`, e.g. YouTube)
// block eruda, which assigns plain strings to innerHTML & co. Install a default
// policy that lets strings through only when eruda's own code is on the call stack,
// and keep enforcing the page's rules for everything else.
(() => {
    if (!window.trustedTypes || trustedTypes.defaultPolicy) return;

    // Firefox reports frames of scripts injected by extensions in the page as
    // "<anonymous code>", while page scripts have their URL (or "> eval").
    // Stack: [0] fromExtension, [1] policy rule, [2] code assigning to the sink.
    const fromExtension = () => {
        const caller = new Error().stack.split("\n")[2] ?? "";
        return caller.includes("@<anonymous code>:");
    };

    // Rules of a default policy the page creates itself afterwards
    let pageRules = null;
    const rule = (type) => (value, ...args) => {
        if (fromExtension()) return value;
        // null blocks the assignment, as if there was no default policy
        return pageRules?.[type] ? pageRules[type](value, ...args) : null;
    };

    const createPolicy = trustedTypes.createPolicy.bind(trustedTypes);
    let policy;
    try {
        policy = createPolicy("default", {
            createHTML: rule("createHTML"),
            createScript: rule("createScript"),
            createScriptURL: rule("createScriptURL"),
        });
    } catch (err) {
        console.warn("[Mobile DevTools] Can't create a Trusted Types policy, eruda may not work on this page:", err);
        return;
    }

    // The page can't create its own default policy anymore: route it through ours
    trustedTypes.createPolicy = function (name, rules) {
        if (name !== "default") return createPolicy(name, rules);
        if (pageRules) throw new TypeError('Policy with name "default" already exists.');
        pageRules = rules ?? {};
        return policy;
    };
})();
