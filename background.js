// Page-start loading is driven by the granted host permissions: the popup only
// requests or removes the permission of a site, and the registered content
// script is synced here. The popup can't do it itself, Firefox closes it when
// the permission prompt shows up.
const AUTOLOAD_ID = "eruda-autoload";

async function syncAutoload() {
    const { origins } = await browser.permissions.getAll();
    const scripts = await browser.scripting.getRegisteredContentScripts({ ids: [AUTOLOAD_ID] });
    const current = scripts.length ? scripts[0].matches : [];
    if (current.length === origins.length && origins.every((o) => current.includes(o))) return;

    if (scripts.length) {
        await browser.scripting.unregisterContentScripts({ ids: [AUTOLOAD_ID] });
    }
    if (!origins.length) return;
    await browser.scripting.registerContentScripts([{
        id: AUTOLOAD_ID,
        matches: origins,
        js: ["trusted_types.js", "early_head.js", "eruda.js", "network.js", "fonts.js", "early_eruda.js"],
        runAt: "document_start",
        world: "MAIN",
        persistAcrossSessions: true,
    }]);
}

// Serialize syncs: concurrent unregister/register calls would conflict
let pending = Promise.resolve();
function scheduleSync() {
    pending = pending.then(syncAutoload).catch((err) => console.error(`failed to update auto-load: ${err}`));
}

browser.permissions.onAdded.addListener(scheduleSync);
browser.permissions.onRemoved.addListener(scheduleSync);
browser.runtime.onInstalled.addListener(scheduleSync);
