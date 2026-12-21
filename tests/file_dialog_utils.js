// Working with files and folders in the file dialog.

const div_utils = require('./div_utils');
const { fix_selector } = require('./div_utils');
const { wait_for_prompt, wait_for_toolbar_button } = require('./page_utils');

function wait_for_file_browser(client) {
    client.waitForElementPresent('#div_fileb-contents[data-loading="false"]', 10000, "File browser content finished loading");
}

function navigate_to_folder(client, folder_name) {

    let root_button = "#navbar_\\2f";
    client.waitForElementPresent(root_button, 2000, "Find root button")
        .click(root_button);

    wait_for_file_browser(client);

    if (folder_name === "~") {
        return;
    }

    let new_folder_selector = "#new_folder";
    let folder_path = folder_name.split("/");

    for (let f of folder_path) {
        let folder_name_div = "#" + div_utils.fix_selector(f);

        client.elements('css selector', folder_name_div, function (result) {
            // folder not created, so create it
            if (!result.value || result.value.length === 0) {
                client.click(new_folder_selector);
                wait_for_prompt(client, "new folder name");
                client.setAlertText(f)
                    .acceptAlert();
            }

            client.waitForElementPresent(folder_name_div, 2000, "Find folder: " + folder_name_div)
                .click(folder_name_div);
            wait_for_file_browser(client);
        });

    }
}

// Open the load dialog in the given folder, to manage the files in it.
function open_file_dialog(client, folder_name) {
    let load_button = "#\\2f Toolbars\\2f MainMenu\\2f MainMenu\\2e buttons\\2e model\\2f loadModel";

    wait_for_toolbar_button(client, load_button, "load");
    client.click(load_button)
        .waitForElementPresent("#dialog_btn", 5000, "Load menu opens");

    navigate_to_folder(client, folder_name);
}

function close_file_dialog(client) {
    client.waitForElementPresent("#dialog_cancel_btn", 2000, "Looking for close")
        .click("#dialog_cancel_btn")
        .waitForElementNotPresent("#dialog_cancel_btn", 2000, "Load menu closes");
}

// In an open file dialog: select a file, click one of the buttons below the
// list and answer its prompt (`answer` is undefined for a yes/no question).
// Then wait for the message with the result.
function file_action(client, button, filename, answer, message) {
    let file_selector = "#" + fix_selector(filename);
    client.waitForElementPresent(file_selector, 2000, "Find file: " + filename)
        .click(file_selector)
        .waitForElementPresent(".fileb_icon_selected > " + file_selector, 2000,
            "File selected: " + filename)
        .click(button);
    wait_for_prompt(client, button + " " + filename);
    if (answer !== undefined) {
        client.setAlertText(answer);
    }
    client.acceptAlert()
        .assert.textEquals("span.feedback", message);
}

function expect_file(client, filename) {
    client.waitForElementPresent("#" + fix_selector(filename), 2000, "Find file: " + filename);
}

function expect_no_file(client, filename) {
    client.waitForElementNotPresent("#" + fix_selector(filename), 2000,
        "No longer in this folder: " + filename);
}

function rename_file(client, old_filename, new_filename, folder_path = "/") {
    file_action(client, "#rename_file", old_filename, new_filename,
        "renamed " + folder_path + old_filename + " to " + folder_path + new_filename);
    expect_no_file(client, old_filename);
    expect_file(client, new_filename);
}

function move_file(client, filename, to_folder, folder_path = "/") {
    file_action(client, "#move_file", filename, to_folder,
        "moved " + folder_path + filename + " to " + to_folder);
    expect_no_file(client, filename);
}

// Move a file to a folder that already has one with that name.
function move_file_refused(client, filename, to_folder) {
    file_action(client, "#move_file", filename, to_folder, filename + " already exists");
    expect_file(client, filename);
}

function delete_file(client, filename, folder_path = "/") {
    file_action(client, "#delete_file", filename, undefined,
        "deleted " + folder_path + filename);
    expect_no_file(client, filename);
}

// In an open file dialog: click one of the folder buttons, which act on the
// folder that is open, and answer its prompt (see file_action).
function folder_action(client, button, answer, message) {
    client.click(button);
    wait_for_prompt(client, button);
    if (answer !== undefined) {
        client.setAlertText(answer);
    }
    client.acceptAlert()
        .assert.textEquals("span.feedback", message);
    wait_for_file_browser(client);
}

module.exports = {
    navigate_to_folder,
    open_file_dialog,
    close_file_dialog,
    expect_file,
    expect_no_file,
    rename_file,
    move_file,
    move_file_refused,
    delete_file,
    folder_action,
};
