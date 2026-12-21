// Files that disappear from the server while a user is working, for example
// deleted in another window: each case must end in a readable error message.

const fs = require('fs');
const user_utils = require('./user_utils');
const { fix_selector } = require('./div_utils');
const { wait_for_toolbar_button } = require('./page_utils');
const { navigate_to_folder } = require('./file_dialog_utils');
const mouse_tracking = require('./mouse_tracking.js');

// run_tests.sh makes a fresh copy of this folder for each run
const user_folder = './users/testuser/';
const main_menu = "#\\2f Toolbars\\2f MainMenu\\2f MainMenu\\2e buttons\\2e model\\2f ";

function click_menu_button(client, name) {
    wait_for_toolbar_button(client, main_menu + name, name);
    client.click(main_menu + name);
}

function expect_error(client, message) {
    client.expect.element('#div_dialog_0').text.to.contain(message).before(5000);
    client.click('#dialog_btn')
        .waitForElementNotPresent('#dialog_btn', 2000, "Error message closes");
}

// Select a file in the dialog that the button opens, delete it from the
// server's disk, and only then press ok.
function open_deleted_file(client, button, folder, filename) {
    const file_selector = '#' + fix_selector(filename);

    click_menu_button(client, button);
    client.waitForElementPresent('#dialog_btn', 5000, "File dialog opens");
    navigate_to_folder(client, folder);
    client.waitForElementPresent(file_selector, 2000, "Find file: " + filename)
        .click(file_selector)
        .waitForElementPresent('.fileb_icon_selected > ' + file_selector, 2000,
            "File selected: " + filename)
        .perform(function () {
            fs.unlinkSync(user_folder + folder + '/' + filename);
        })
        .click('#dialog_btn');
}

module.exports = {

    beforeEach: async function (client) {
        await user_utils.open_atompm(client);
        mouse_tracking.track_mouse(client);
        await user_utils.ensure_logged_in(client);
    },

    'Login': async function (client) {
        await user_utils.login(client);
    },

    'Load missing toolbar': function (client) {
        open_deleted_file(client, 'loadToolbar', 'Toolbars/Ecore', 'Export2Ecore.buttons.model');
        expect_error(client, "File not found: /Toolbars/Ecore/Export2Ecore.buttons.model");
    },

    'Load missing model': function (client) {
        open_deleted_file(client, 'loadModel', 'Formalisms/Annotation', 'AnnotationMM.model');
        expect_error(client, "File cannot be read: /Formalisms/Annotation/AnnotationMM.model");
    },

    // last: the user's folder is gone afterwards
    'Open file dialog without a user folder': function (client) {
        client.perform(function () {
            fs.rmSync(user_folder, { recursive: true });
        });
        click_menu_button(client, 'loadModel');
        expect_error(client, "Cannot load file list");
    },

};
