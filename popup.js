const openButton = document.getElementById("open");

async function getActiveTab() {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    return tab;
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

    // Already loaded: just open the panel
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
        files: ["trusted_types.js", "eruda.js"],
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

    openButton.addEventListener("click", async () => {
        try {
            await openDevTools(tab);
        } catch (err) {
            console.error(`failed to execute script: ${err}`);
        }
        window.close();
    });
}

main();
