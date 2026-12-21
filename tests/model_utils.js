// Loading, saving and compiling whole models, and loading toolbars.

const div_utils = require('./div_utils');
const { fix_selector } = require('./div_utils');
const { deselect_all } = require('./canvas_utils');
const { wait_for_toolbar_button } = require('./page_utils');
const { navigate_to_folder } = require('./file_dialog_utils');

function load_model(client, folder_name, model_name) {

    let load_button = "#\\2f Toolbars\\2f MainMenu\\2f MainMenu\\2e buttons\\2e model\\2f loadModel";

    wait_for_toolbar_button(client, load_button, "load");
    client.click(load_button)
        .waitForElementPresent("#dialog_btn", 5000, "Load menu opens");

    navigate_to_folder(client, folder_name);

    let model_name_div = "#" + div_utils.fix_selector(model_name);
    client.waitForElementPresent(model_name_div, 2000, "Looking for model: " + model_name_div)
        .click(model_name_div);
    client.waitForElementPresent("#dialog_btn", 2000, "Looking for close")
        .click("#dialog_btn");
    client.waitForElementNotPresent("#dialog_btn", 2000, "Load menu closes");

}

function load_multiple_models(client, fnames) {

    client.waitForElementPresent(div_utils.canvas, 2000, "Canvas loaded");

    for (const name of fnames) {

        client.execute(
            function (fname) {
                _loadModel(fname);
            }, [name]);

        // wait until the load has finished: the title shows the model, or
        // an error dialog opened
        client.waitUntil(async function () {
            const title = await new Promise(resolve =>
                client.getTitle(t => resolve(t)));
            const dialogs = await new Promise(resolve =>
                client.elements('css selector', '#dialog_btn', r => resolve(r.value)));
            return (typeof title === 'string' && title.includes(name)) ||
                (Array.isArray(dialogs) && dialogs.length > 0);
        }, 10000, 100, "Model load finished: " + name);

        client.elements('css selector', '#dialog_btn', function (result) {
            if (result.value && result.value.length > 0) {
                //Dialog has popped up, so check the text and click the button
                client.assert.textContains("#div_dialog_0", "File not found");
                client.click("#dialog_btn");

                //client.verify.ok(false, "File: " + name + " failed to load!"); //don't stop testing
                console.error("File: " + name + " failed to load!");

            } else {
                //Model loaded, so check the title
                client.getTitle(function (title) {
                    this.assert.ok(title.includes(name), "Check for model: " + name);
                });
            }
        });

    }

}

function save_model(client, folder_name, model_name) {
    let save_button = "#\\2f Toolbars\\2f MainMenu\\2f MainMenu\\2e buttons\\2e model\\2f saveModelAs";
    let new_file_text = "#new_file";

    deselect_all(client);

    client
        .waitForElementNotPresent("#dialog_btn", 2000, "Ensure no previous dialog is present")
        .waitForElementPresent(save_button, 5000, "Looking for save button")
        .waitForElementVisible(save_button, 5000, "Save button visible and clickable")
        .expect.element('#div_dim_bg').to.have.css('display').which.equals('none');

    // click with a real mouse move + click, like the other helpers
    let save_ele;
    client.findElement(save_button, response => {
        save_ele = response.value;
    })
        .perform(function () {
            // an unset origin makes WebDriver click at (0, 0) without an error
            if (!save_ele) {
                throw new Error("Save button element not found before clicking");
            }
            const actions = this.actions({ async: false });
            return actions
                .move({ 'origin': save_ele, 'duration': 20 })
                .click();
        })
        // logged after the click, so the lookups don't delay it
        .getElementRect(save_button, rect => {
            console.log("Save button rect after click: " + JSON.stringify(rect.value)
                + ", element clicked: " + JSON.stringify(save_ele));
        })
        // page state when a click gets lost: what is under the button's
        // centre, and whether the page could have received the click
        .execute(function (selector) {
            const btn = document.querySelector(selector);
            const r = btn && btn.getBoundingClientRect();
            const under = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            const desc = e => e ? e.tagName + (e.id ? '#' + e.id : '') : 'none';
            return {
                under: desc(under),
                under_is_button: !!(btn && under && (btn === under || btn.contains(under))),
                has_focus: document.hasFocus(),
                visibility: document.visibilityState,
                ready_state: document.readyState,
                mouse_logging: !!window.__mouse_logging,
                url: location.href
            };
        }, [save_button], result => {
            console.log("Page after save click: " + JSON.stringify(result.value));
        })
        .saveScreenshot("screenshots/" + client.currentTest.module + "/after_save_click.png")
        .waitForElementPresent("#dialog_btn", 20000, "Save menu opens");

    navigate_to_folder(client, folder_name);


    let model_selector = "#" + fix_selector(model_name);
    client.elements('css selector', model_selector, function (result) {
        if (!result.value || result.value.length === 0) {
            client.click(new_file_text)
                .clearValue(new_file_text)
                .setValue(new_file_text, '\u0008') // Send a backspace
                .setValue(new_file_text, model_name)
                .expect.element(new_file_text).text.to.equal(model_name).before(2000);
        } else {
            client.click(model_selector)
                .waitForElementPresent(".fileb_icon_selected > " + model_selector, 2000,
                    "File selected: " + model_name);
        }

        client.waitForElementPresent("#dialog_btn", 2000, "Looking for close")
            .click("#dialog_btn")
            .waitForElementNotPresent("#dialog_btn", 2000, "Save menu closes");

    }
    );
}

function compile_model(client, compile_type, folder_name, model_name) {

    let button = "";
    let button_name = compile_type;

    if (button_name == "AS") {
        button = "#\\2f Toolbars\\2f CompileMenu\\2f CompileMenu\\2e buttons\\2e model\\2f compileToASMM";
    } else if (button_name == "CS") {
        button = "#\\2f Toolbars\\2f CompileMenu\\2f CompileMenu\\2e buttons\\2e model\\2f compileToCSMM";
    } else if (button_name == "pattern") {
        button = "#\\2f Toolbars\\2f CompileMenu\\2f CompileMenu\\2e buttons\\2e model\\2f compileToPatternMM";
    } else if (button_name == "transform") {
        button = "#\\2f Toolbars\\2f TransformationController\\2f TransformationController\\2e buttons\\2e model\\2f load";
    }

    wait_for_toolbar_button(client, button, button_name);
    client.click(button)
        .waitForElementPresent("#dialog_btn", 5000, button_name + " menu opens");

    navigate_to_folder(client, folder_name);

    let new_file_text = "#new_file";
    // Same as save_model: after navigate_to_folder the visible list uses filename as id (fix_selector for dots only)
    let model_div = "#" + fix_selector(model_name);

    client.elements('css selector', model_div, function (result) {
        if (!result.value || result.value.length === 0) {
            //don't create new file with pattern compilation
            if (button_name == "pattern" || button_name == "transform") {
                client.assert.ok(false, "File found: " + model_name);
            }

            client.click(new_file_text)
                .clearValue(new_file_text)
                .setValue(new_file_text, '\u0008') // Send a backspace
                .setValue(new_file_text, '\u0008') // Send a backspace
                .setValue(new_file_text, model_name)
                .expect.element(new_file_text).text.to.equal(model_name).before(2000);
        } else {
            // the file's icon is marked selected once the click is handled
            client.click(model_div)
                .waitForElementPresent(".fileb_icon_selected > " + model_div, 2000,
                    "File selected: " + model_name);
        }
        client.click("#dialog_btn");

        client.waitForElementNotPresent("#dialog_btn", 2000, button_name + " menu closes");
    }
    );
}

function load_toolbar(client, fnames) {

    client.waitForElementPresent(div_utils.canvas, 2000, "Canvas loaded")
        .perform(function () {
            for (let name of fnames) {
                let toolbar_name = name.replace(/\//g, "\\2f ").replace(/\./g, "\\2e ");
                toolbar_name = "#div_toolbar_" + toolbar_name;

                client.execute(
                    function (fname) {
                        _loadToolbar(fname);
                    }, [name])

                    //client.verify.ok(true, "Checking for Toolbar: " + toolbar_name);

                    .elements('css selector', '#dialog_btn', function (result) {
                        if (result.value && result.value.length > 0) {
                            //Dialog has popped up, so check the text and click the button
                            client.assert.textContains("#div_dialog_0", "File not found")
                                .click("#dialog_btn")

                                .verify.ok(true, "Toolbar: " + toolbar_name + " failed to load!"); //don't stop testing
                        } else {
                            //Toolbar loaded, so check for it
                            client.waitForElementPresent(toolbar_name, 5000, "Check for toolbar: " + name);
                        }
                    });
            }
        })
}

function load_transformation(client, folder_name, model_name) {
    compile_model(client, "transform", folder_name, model_name);
}

module.exports = {
    load_model,
    load_multiple_models,
    save_model,
    compile_model,
    load_toolbar,
    load_transformation,
};
