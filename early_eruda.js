// Runs in the page (MAIN world) at document_start, right after eruda.js.
// Loading eruda.js this early already hooks XHR/fetch/WebSocket, but eruda.init()
// needs document.body. Until then, console calls and uncaught errors are
// buffered here and replayed in eruda's console once it is initialized.
(() => {
    // Undo early_head.js: the real document.head getter is needed from now on
    const headStash = window.__erudaHeadStash;
    delete window.__erudaHeadStash;
    delete document.head;

    const methods = ["log", "info", "warn", "error", "debug", "dir", "table"];
    const buffer = [];
    const original = {};
    let initialized = false;

    for (const method of methods) {
        const orig = console[method];
        if (typeof orig !== "function") continue;
        original[method] = orig;
        console[method] = function (...args) {
            // A reference kept by the page: forward to the (eruda) console
            if (initialized) return console[method](...args);
            buffer.push([method, args]);
            return orig.apply(console, args);
        };
    }

    const onError = (event) => {
        buffer.push(["error", [event.error || event.message]]);
    };
    const onRejection = (event) => {
        buffer.push(["error", ["Uncaught (in promise)", event.reason]]);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    const init = () => {
        window.removeEventListener("error", onError);
        window.removeEventListener("unhandledrejection", onRejection);
        // Restore console so eruda wraps the original methods, not ours
        Object.assign(console, original);
        initialized = true;

        if (headStash) document.head.append(...headStash.childNodes);
        eruda.init();

        const erudaConsole = eruda.get("console");
        for (const [method, args] of buffer) {
            erudaConsole[method]?.(...args);
        }
        buffer.length = 0;
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init, { once: true });
    } else {
        init();
    }
})();
