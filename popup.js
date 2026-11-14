const AUTOLOAD_ID = "eruda-autoload";

const openButton = document.getElementById("open");
const autoloadCheckbox = document.getElementById("autoload");
const hostLabel = document.getElementById("host");

async function getActiveTab() {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    return tab;
}

// Match pattern for the site of the tab, or null if the page can't be targeted
function getPattern(url) {
    try {
        const { protocol, hostname } = new URL(url);
        if (protocol !== "http:" && protocol !== "https:") return null;
        return `*://${hostname}/*`;
    } catch {
        return null;
    }
}

async function getAutoloadPatterns() {
    const [script] = await browser.scripting.getRegisteredContentScripts({ ids: [AUTOLOAD_ID] });
    return script ? script.matches : [];
}

async function setAutoloadPatterns(matches) {
    const scripts = await browser.scripting.getRegisteredContentScripts({ ids: [AUTOLOAD_ID] });
    if (scripts.length) {
        await browser.scripting.unregisterContentScripts({ ids: [AUTOLOAD_ID] });
    }
    if (!matches.length) return;
    await browser.scripting.registerContentScripts([{
        id: AUTOLOAD_ID,
        matches,
        js: ["trusted_types.js", "early_head.js", "eruda.js", "network.js", "early_eruda.js"],
        runAt: "document_start",
        world: "MAIN",
        persistAcrossSessions: true,
    }]);
}

async function openDevTools(tab) {
    const target = { tabId: tab.id };
    // Eruda must run in the page context (MAIN world), not in the isolated
    // content script sandbox: there its touch/pointer handling and its
    // console/network hooks break.
    const [{ result: loaded }] = await browser.scripting.executeScript({
        target,
        world: "MAIN",
        func: () => typeof window.eruda !== "undefined",
    });

    // Already loaded (manually or at page start): just open the panel
    if (loaded) {
        await browser.scripting.executeScript({
            target,
            world: "MAIN",
            func: () => {
                if (eruda._isInit) eruda.show();
            },
        });
        return;
    }

    // Inject the eruda script in the page
    await browser.scripting.executeScript({
        target,
        world: "MAIN",
        files: ["trusted_types.js", "eruda.js", "network.js"],
    });

    // Initialize eruda after including it
    await browser.scripting.executeScript({
        target,
        world: "MAIN",
        func: () => {
            eruda.init();
            eruda.show();
        },
    });
}

async function main() {
    const tab = await getActiveTab();
    const pattern = getPattern(tab.url);

    openButton.addEventListener("click", async () => {
        try {
            await openDevTools(tab);
        } catch (err) {
            console.error(`failed to execute script: ${err}`);
        }
        window.close();
    });

    if (!pattern) {
        autoloadCheckbox.disabled = true;
        hostLabel.textContent = "this page";
        return;
    }

    hostLabel.textContent = new URL(tab.url).hostname;
    autoloadCheckbox.checked = (await getAutoloadPatterns()).includes(pattern);

    autoloadCheckbox.addEventListener("change", async () => {
        const enable = autoloadCheckbox.checked;
        try {
            // Must be requested synchronously from the click, before any other await
            if (enable && !(await browser.permissions.request({ origins: [pattern] }))) {
                autoloadCheckbox.checked = false;
                return;
            }
            const patterns = (await getAutoloadPatterns()).filter((p) => p !== pattern);
            if (enable) patterns.push(pattern);
            await setAutoloadPatterns(patterns);
        } catch (err) {
            console.error(`failed to update auto-load: ${err}`);
            autoloadCheckbox.checked = !enable;
        }
    });
}

main();
