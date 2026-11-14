// Runs in the page (MAIN world) right after eruda.js.
// eruda.js hooks XHR/fetch/WebSocket as soon as it loads and queues the events
// until the network panel enables the Network domain. But the panel enables it
// before listening to it, so the queued events are lost: delay the first enable.
(() => {
    const domain = eruda.chobitsu.domain("Network");
    const enable = domain.enable;
    domain.enable = function (...args) {
        domain.enable = enable;
        queueMicrotask(() => enable.apply(this, args));
    };
})();

// eruda's network panel only sees requests made through XHR/fetch/WebSocket, which
// it hooks. Everything else the page loads (the document, scripts, stylesheets,
// images, fonts...) is missing, so add those from the Resource Timing API.
(() => {
    // XHR/fetch started from now on are already captured by eruda's hooks
    const hookTime = performance.now();
    const isHooked = (entry) =>
        (entry.initiatorType === "fetch" || entry.initiatorType === "xmlhttprequest") &&
        entry.startTime >= hookTime;

    // null until eruda is initialized, then the network panel (if any)
    let network = null;
    const pending = [];
    let nextId = 0;
    // Firefox reports the navigation entry again when the page has loaded
    const seen = new WeakSet();

    const add = (entry) => {
        if (isHooked(entry) || entry.name.includes("__chobitsu-hide__=true")) return;
        if (network === null) {
            pending.push(entry);
            return;
        }
        if (!network || seen.has(entry)) return;
        seen.add(entry);

        const requestId = `resource-${nextId++}`;
        const timestamp = (ms) => (performance.timeOrigin + ms) / 1000;
        network._reqWillBeSent({
            requestId,
            timestamp: timestamp(entry.startTime),
            request: { url: entry.name, method: "GET", headers: {} },
        });
        const request = network._requests[requestId];
        // Not recording
        if (!request) return;

        // 0 for cross-origin resources without Timing-Allow-Origin
        const status = entry.responseStatus;
        if (status) {
            network._resReceived({ requestId, response: { status } });
        } else {
            request.status = "-";
        }
        request.type = entry.entryType === "navigation" ? "document" : entry.initiatorType;
        request.subType = request.type;
        network._loadingFinished({
            requestId,
            timestamp: timestamp(entry.responseEnd),
            encodedDataLength: entry.transferSize || entry.encodedBodySize,
        });
    };

    // Buffered: also gets the entries of everything loaded before this script
    try {
        const observer = new PerformanceObserver((list) => list.getEntries().forEach(add));
        observer.observe({ type: "navigation", buffered: true });
        observer.observe({ type: "resource", buffered: true });
    } catch (err) {
        console.warn("[Mobile DevTools] Can't list the resources loaded by the page:", err);
        return;
    }

    // The network panel only exists once eruda is initialized (by popup.js, or by
    // early_eruda.js at page start)
    const init = eruda.init;
    eruda.init = function (...args) {
        eruda.init = init;
        const result = init.apply(this, args);
        network = eruda.get("network") ?? false;
        pending.splice(0).forEach(add);
        return result;
    };
})();
