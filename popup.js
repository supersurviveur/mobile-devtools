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
        files: ["trusted_types.js", "eruda.js", "network.js", "fonts.js"],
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
    // Page-start loading is enabled on a site iff its host permission is
    // granted, background.js registers the content script accordingly
    autoloadCheckbox.checked = await browser.permissions.contains({ origins: [pattern] });

    autoloadCheckbox.addEventListener("change", async () => {
        const enable = autoloadCheckbox.checked;
        try {
            // Must be requested synchronously from the click, before any other await
            const ok = enable
                ? await browser.permissions.request({ origins: [pattern] })
                : await browser.permissions.remove({ origins: [pattern] });
            if (!ok) autoloadCheckbox.checked = !enable;
        } catch (err) {
            console.error(`failed to update auto-load: ${err}`);
            autoloadCheckbox.checked = !enable;
        }
    });
}

main();
