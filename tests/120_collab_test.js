/*
 * This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
 * Copyright 2011 by the AToMPM team and licensed under the LGPL
 * See COPYING.lesser and README.md in the root of this project for full details
 */

// Three windows work on one model: A creates it, B joins through the screen
// share link (same icons and layout as A), and C through the model share link
// (own icons and layout). Each testcase continues from the previous one.

const user_utils = require('./user_utils');
const canvas_utils = require('./canvas_utils');
const model_utils = require('./model_utils');
const div_utils = require('./div_utils');
const { wait_for_toolbar_button } = require('./page_utils');
const mouse_tracking = require('./mouse_tracking.js');

const formalism = '/Formalisms/__LanguageSyntax__/SimpleClassDiagram/SimpleClassDiagram';
const class_button = "#\\/Formalisms\\/__LanguageSyntax__\\/SimpleClassDiagram\\/SimpleClassDiagram\\.umlIcons\\.metamodel\\/ClassIcon";
const collab_button = "#\\2f Toolbars\\2f MainMenu\\2f MainMenu\\2e buttons\\2e model\\2f collab";
const name_field = "#tr_name > td:nth-child(2) > textarea";

const first_class = div_utils.get_class_div(0);
const second_class = div_utils.get_class_div(1);
const uml_icons = '[id*="SimpleClassDiagram.umlIcons/"][id$=".instance"]';
const uml_links = '[id*="SimpleClassDiagram.umlIcons/"][id*="Link/"][id$=".instance"]';
const default_icons = '[id*="SimpleClassDiagram.defaultIcons/"][id$=".instance"]';

const TIMEOUT = 5000;
const windows = {};
const links = {};

function use_window(client, name) {
    client.perform(function () {
        client.switchToWindow(windows[name]);
    });
}

function remember_window(client, name) {
    client.windowHandle(function (result) {
        windows[name] = result.value;
    });
}

// Open a share link in a new window, and wait for the shared model.
function join(client, name, link) {
    client.perform(function () {
        client.openNewWindow('window');
        remember_window(client, name);
        client.url(links[link])
            .waitForElementPresent(first_class, 10000, name + " shows the shared model");
        mouse_tracking.track_mouse(client);
    });
}

// Run the checks in each of the windows.
function check_in(client, names, check) {
    for (const name of names) {
        use_window(client, name);
        check(name);
    }
}

function rename_class(client, name, new_name, others) {
    use_window(client, name);
    canvas_utils.set_attribs(client, 0, { [name_field]: new_name });
    check_in(client, others, other => {
        client.expect.element(first_class).text.to.contain(new_name).before(TIMEOUT);
        client.assert.ok(true, other + " shows the name that " + name + " set: " + new_name);
    });
}

function get_position(client, element, positions, name) {
    client.getLocation(element, function (result) {
        positions[name] = result.value;
    });
}

// Open the share dialog, and remember its links.
function open_share_dialog(client) {
    wait_for_toolbar_button(client, collab_button, "collab");
    client.click(collab_button)
        .waitForElementPresent("#modelShareLink > a", 2000, "Share links shown");
    for (const link of ['screenShareLink', 'modelShareLink']) {
        client.getAttribute("#" + link + " > a", "href", function (result) {
            links[link] = result.value;
        });
    }
}

function close_share_dialog(client) {
    client.click("#dialog_btn")
        .waitForElementNotPresent("#dialog_btn", 2000, "Share dialog closes");
}

// Paste into the name field of A's class, compare, and cancel the edit.
function check_clipboard(client, link) {
    use_window(client, 'A');
    client.click(first_class + " > text")
        .waitForElementPresent('rect.canvas_selection', 2000, "Class selected")
        .perform(function () {
            return this.actions({ async: false }).sendKeys(client.Keys.INSERT);
        })
        .waitForElementPresent(name_field, 5000, "Editing menu opens")
        .clearValue(name_field)
        .click(name_field)
        .perform(function () {
            return this.actions({ async: false })
                .keyDown(client.Keys.CONTROL).sendKeys('v').keyUp(client.Keys.CONTROL);
        })
        .getValue(name_field, function (result) {
            client.assert.strictEqual(result.value, links[link], "Copied: " + link);
        })
        .click("#dialog_cancel_btn")
        .waitForElementNotPresent("#dialog_btn", 2000, "Editing menu closes");
    canvas_utils.deselect_all(client);
}

function check_copy_buttons(client, name) {
    for (const link of ['screenShare', 'modelShare']) {
        use_window(client, name);
        open_share_dialog(client);
        client.click("#" + link + "CopyBtn");
        close_share_dialog(client);
        check_clipboard(client, link + 'Link');
    }
}

module.exports = {
    before: async function (client) {
        await user_utils.open_atompm(client);
        mouse_tracking.track_mouse(client);
        remember_window(client, 'A');
    },

    'Login': async function (client) {
        await user_utils.login(client);
    },

    'A creates a model': function (client) {
        model_utils.load_toolbar(client, [formalism + '.umlIcons.metamodel']);
        client.waitForElementPresent(class_button, 2000, "Check for class icon...")
            .click(class_button);
        canvas_utils.create_class(client, 50, 200, 0);
        canvas_utils.set_attribs(client, 0, { [name_field]: "ClassA" });
        model_utils.save_model(client, "collab", "collab.model");
    },

    'The share links can be copied': function (client) {
        check_copy_buttons(client, 'A');
    },

    // Browsers give http pages less access to the clipboard, except on
    // localhost. 0.0.0.0 is also this machine, but counts as another host.
    'The share links can be copied on another host': function (client) {
        client.perform(function () {
            client.openNewWindow('window');
            remember_window(client, 'D');
            client.url(client.launch_url.replace('localhost', '0.0.0.0'));
        })
            .perform(async function () {
                await user_utils.login(client);
            });
        check_copy_buttons(client, 'D');
        use_window(client, 'D');
        client.closeWindow();
        use_window(client, 'A');
    },

    'B and C join through the share links': function (client) {
        open_share_dialog(client);
        close_share_dialog(client);

        join(client, 'B', 'screenShareLink');
        join(client, 'C', 'modelShareLink');
        check_in(client, ['B', 'C'], () => {
            client.expect.element(first_class).text.to.contain("ClassA").before(TIMEOUT);
        });
    },

    'B and C can share the model too': function (client) {
        const from = {};
        for (const name of ['A', 'B', 'C']) {
            use_window(client, name);
            open_share_dialog(client);
            client.perform(function () {
                from[name] = { ...links };
                console.log("links from " + name + ": " + JSON.stringify(from[name]));
            });
            close_share_dialog(client);
        }
        client.perform(function () {
            client.assert.deepStrictEqual(from.B, from.A, "B gives the same links as A");
        });

        // C has its own icons, so its links differ: try one
        join(client, 'D', 'modelShareLink');
        rename_class(client, 'D', "FromD", ['A', 'B', 'C']);
        use_window(client, 'D');
        client.closeWindow();
        use_window(client, 'A');
    },

    'Everyone sees a new name': function (client) {
        rename_class(client, 'A', "FromA", ['B', 'C']);
        rename_class(client, 'B', "FromB", ['A', 'C']);
        rename_class(client, 'C', "FromC", ['A', 'B']);
    },

    'Everyone sees a new class and link': function (client) {
        use_window(client, 'A');
        canvas_utils.create_class(client, 300, 200, 1);
        check_in(client, ['B', 'C'], name => {
            client.waitForElementPresent(second_class, TIMEOUT, name + " shows the new class");
        });

        use_window(client, 'A');
        // tiny offsets to not hit other arrows
        canvas_utils.create_assoc(client, first_class, second_class,
            "#div_dialog_0 > select > option:nth-child(1)", [3, 5], [4, 5]);
        check_in(client, ['B', 'C'], name => {
            client.waitForElementPresent(uml_links, TIMEOUT, name + " shows the new link");
        });
    },

    'B sees a move, C does not': function (client) {
        const before = {}, after = {};
        check_in(client, ['A', 'B', 'C'], name => get_position(client, second_class, before, name));

        use_window(client, 'A');
        // grab the lower right corner, as the link covers the centre
        canvas_utils.move_element(client, second_class, second_class, [60, 40], [160, 140]);
        get_position(client, second_class, after, 'A');

        use_window(client, 'B');
        client.waitUntil(async function () {
            const now = await new Promise(resolve =>
                client.getLocation(second_class, response => resolve(response.value)));
            return !!now && Math.abs(now.x - after.A.x) <= 1 && Math.abs(now.y - after.A.y) <= 1;
        }, TIMEOUT, 100, "B does not show the class where A moved it");

        use_window(client, 'C');
        get_position(client, second_class, after, 'C');
        client.perform(function () {
            console.log("positions before: " + JSON.stringify(before) + ", after: " + JSON.stringify(after));
            client.assert.deepStrictEqual(after.C, before.C, "C keeps its own layout");
        });
    },

    'Everyone sees a deletion': function (client) {
        use_window(client, 'A');
        // click its name, as the link starts at the centre
        canvas_utils.delete_element(client, first_class + " > text");
        check_in(client, ['A', 'B', 'C'], name => {
            client.waitForElementNotPresent(first_class, TIMEOUT, name + " no longer shows the class")
                .waitForElementNotPresent(uml_links, TIMEOUT, name + " no longer shows its link")
                .waitForElementPresent(second_class, TIMEOUT, name + " still shows the other class");
        });
    },

    'B sees other icons, C does not': function (client) {
        use_window(client, 'A');
        model_utils.load_toolbar(client, [formalism + '.defaultIcons.metamodel']);
        check_in(client, ['A', 'B'], name => {
            client.waitForElementPresent(default_icons, TIMEOUT, name + " shows the new icons")
                .waitForElementNotPresent(uml_icons, TIMEOUT, name + " no longer shows the old icons");
        });
        use_window(client, 'C');
        client.waitForElementPresent(second_class, TIMEOUT, "C keeps its own icons")
            .assert.not.elementPresent(default_icons);
    },

    'B and C continue without A': function (client) {
        use_window(client, 'A');
        client.closeWindow();

        use_window(client, 'C');
        canvas_utils.set_attribs(client, 1, { [name_field]: "AfterA" });
        use_window(client, 'B');
        client.expect.element(default_icons).text.to.contain("AfterA").before(TIMEOUT);
    },
};
