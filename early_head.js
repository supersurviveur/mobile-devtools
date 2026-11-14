// Runs in the page (MAIN world) at document_start, right before eruda.js.
// eruda.js appends <style> elements to document.head while loading, but at
// document_start the page has no <head> yet. Until early_eruda.js runs, make
// document.head return a detached stash; its styles are moved to the real
// <head> once eruda is initialized.
(() => {
    if (document.head) return;

    const stash = document.createElement("head");
    // eruda removes its styles with container.removeChild(el), and keeps the
    // stash as their container after they are moved
    stash.removeChild = (node) => {
        node.remove();
        return node;
    };

    const { get } = Object.getOwnPropertyDescriptor(Document.prototype, "head");
    Object.defineProperty(document, "head", {
        configurable: true,
        get() {
            return get.call(this) ?? stash;
        },
    });

    window.__erudaHeadStash = stash;
})();
