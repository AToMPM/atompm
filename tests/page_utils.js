// Waits shared by the other helpers.

// Wait until the page has opened a prompt() dialog.
function wait_for_prompt(client, msg) {
    client.waitUntil(async function () {
        return await new Promise(resolve =>
            client.getAlertText(response => resolve(response.status === 0)));
    }, 3000, 50, "No prompt: " + msg);
}

// Wait until a toolbar button can be clicked: visible, with no dialog over the page.
function wait_for_toolbar_button(client, button, name) {
    client.waitForElementPresent(button, 2000, "Looking for " + name + " button")
        .waitForElementVisible(button, 2000, name + " button visible")
        .waitForElementNotVisible("#div_dim_bg", 2000, "No dialog over the page");
}

// Click a button that sends a request with no visible reply on success,
// and wait until the browser has received the reply to a request whose
// URL contains `path`. Uses the browser's resource timing list; it is
// cleared first so an older reply can't match and the list can't be full.
function click_and_wait_for_reply(client, button, path, timeout, msg) {
    let reply;
    client.execute(function () { performance.clearResourceTimings(); }, [])
        .click(button)
        .waitUntil(async function () {
            reply = await new Promise(resolve => client.execute(function (path) {
                const e = performance.getEntriesByType('resource')
                    .find(e => e.name.includes(path) && e.responseEnd > 0);
                return e ? {status: e.responseStatus, ms: Math.round(e.duration)} : null;
            }, [path], response => resolve(response.value)));
            return !!reply;
        }, timeout, 50, "No reply to " + path + " after clicking " + button)
        .perform(function () {
            console.log("reply to " + path + ": " + JSON.stringify(reply));
            client.assert.ok(true, msg);
        });
}

module.exports = {
    wait_for_prompt,
    wait_for_toolbar_button,
    click_and_wait_for_reply,
};
