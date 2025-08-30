// Exec code when the add-on is clicked
browser.action.onClicked.addListener(async (tab) => {
    try {
        // Inject the eruda script in the page
        await browser.scripting.executeScript({
            target: {
                tabId: tab.id,
            },
            files: ["eruda.js"],
        });

        // Initialize eruda after including it
        await browser.scripting.executeScript({
            target: {
                tabId: tab.id,
            },
            func: () => {
                eruda.init()
            }
        });
    } catch (err) {
        console.error(`failed to execute script: ${err}`);
    }
});
