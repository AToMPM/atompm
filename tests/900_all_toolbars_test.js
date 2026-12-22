// Loads every toolbar that AToMPM ships: button toolbars, and the icons of
// formalisms and of their patterns. All failures are reported at the end.

const fs = require('fs');
const user_utils = require('./user_utils');

// what a new user, like testuser, gets a copy of
const shipped = './users/(default)/';
const TIMEOUT = 10000;

function find_toolbars() {
    return fs.readdirSync(shipped, { recursive: true })
        .map(file => '/' + file)
        .filter(file => /(\.buttons\.model|Icons(\.pattern)?\.metamodel)$/.test(file))
        // starting points for new formalisms, not toolbars
        .filter(file => !file.includes('/__Templates__/'))
        .sort();
}

// Load a toolbar and wait until it is shown or an error dialog opens.
// Returns the error, or '' if the toolbar loaded.
async function load_toolbar(client, toolbar) {
    await client.execute(function (toolbar) {
        _loadToolbar(toolbar);
    }, [toolbar]);

    const deadline = Date.now() + TIMEOUT;
    while (Date.now() < deadline) {
        const state = await client.execute(function (toolbar) {
            const dialog = document.getElementById('div_dialog_0');
            if (dialog && document.getElementById('dialog_btn')) {
                return { error: dialog.innerText };
            }
            return { loaded: !!document.getElementById('div_toolbar_' + toolbar) };
        }, [toolbar]);

        if (state.error !== undefined) {
            await client.click('#dialog_btn')
                .waitForElementNotPresent('#dialog_btn', 2000, "Error message closes");
            return state.error.replace(/\s+/g, ' ').trim();
        }
        if (state.loaded) {
            return '';
        }
        await client.pause(20);
    }
    return 'not shown after ' + TIMEOUT / 1000 + 's';
}

module.exports = {
    before: async function (client) {
        await user_utils.open_atompm(client);
    },

    'Login': async function (client) {
        await user_utils.login(client);
    },

    'Load all toolbars': async function (client) {
        const toolbars = find_toolbars();
        client.assert.ok(toolbars.length > 0, "Toolbars found: " + toolbars.length);

        const failures = [];
        for (const toolbar of toolbars) {
            const error = await load_toolbar(client, toolbar);
            if (error) {
                failures.push(toolbar + ": " + error);
            }
        }
        client.assert.ok(failures.length === 0, failures.length === 0
            ? "All toolbars loaded"
            : failures.length + " of " + toolbars.length + " toolbars failed:\n" + failures.join("\n"));
    },
};
