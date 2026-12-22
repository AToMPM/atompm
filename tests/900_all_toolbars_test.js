// Loads every toolbar that AToMPM ships: button toolbars, and the icons of
// formalisms and of their patterns, with their images. All failures are
// reported at the end.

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

// Check that the toolbar's images load, and come from AToMPM itself: images on
// other websites disappear sooner or later. Returns the error, or ''.
async function check_images(client, toolbar) {
    const broken = await client.executeAsync(function (toolbar, done) {
        const images = document.getElementById('div_toolbar_' + toolbar).querySelectorAll('img, image');
        const urls = new Set(Array.from(images, image => image.src || image.href.baseVal)
            .map(url => new URL(url, location.href)));
        Promise.all(Array.from(urls, url => new Promise(resolve => {
            if (url.origin !== location.origin && url.protocol !== 'data:') {
                resolve('image on another website: ' + url.href);
                return;
            }
            const image = new Image();
            image.onload = () => resolve('');
            image.onerror = () => resolve('missing image: ' + decodeURI(url.pathname));
            image.src = url.href;
        }))).then(results => done(results.filter(result => result)));
    }, [toolbar]);
    return Array.from(new Set(broken)).join(', ');
}

// Load a toolbar and wait until it is shown or an error dialog opens.
// Returns the error, or '' if the toolbar and its images loaded.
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
            return check_images(client, toolbar);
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
