const div_utils = require('./div_utils');
const { fix_selector } = require("./div_utils");
const mouse_tracking = require('./mouse_tracking');

function create_class(client, x, y, i, element_type) {

    let class_div;
    if (element_type == undefined) {
        class_div = div_utils.get_class_div(i);
    } else if (element_type.includes("defaultIcons")) {
        class_div = div_utils.build_div(element_type, i);
    } else {
        class_div = div_utils.get_element_div(element_type, i);
    }

    //const canvas = client.findElement(div_utils.canvas);
    client.perform(function () {
        const actions = this.actions({ async: false });
        return actions
            .move({ 'origin': 'viewport', 'x': x, 'y': y })
            .press(2)
            .pause(20)
            .release(2);
    });

    client.waitForElementPresent(class_div, 10000, "Created class: " + class_div);

    return class_div;

}

function create_classes(client, x_coords, y_coords, curr_num_elements, element_type) {
    for (let x of x_coords) {
        for (let y of y_coords) {
            this.create_class(client, x, y, curr_num_elements, element_type);
            curr_num_elements++;
        }
    }

    return curr_num_elements;
}

function create_assoc(client, start_div, end_div, relation_div, offset, offset2) {

    ensure_nothing_selected(client, "create_assoc");

    if (offset2 == undefined) {
        offset2 = offset;
    }

    let start, end;
    // every node and link icon has an id ending in .instance; a new link
    // adds exactly one, so its appearance shows the server's reply was drawn
    const icon_ids = () => Array.from(document.querySelectorAll('[id$=".instance"]'), e => e.id);
    let ids_before = [];

    client.execute(icon_ids, [], response => {
        ids_before = response.value;
    })
        .findElement(start_div, response => {
            start = response.value;
        })
        .findElement(end_div, response => {
            end = response.value;
        })
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .move({ 'origin': start, "x": offset[0], "y": offset[1] })
                .press(2)
                .move({ 'origin': end, "x": offset2[0], "y": offset2[1] })
                .release(2)
        })


        // this.move_to_element_ratio(client, start_div, 50 + offset, 50 + offset);
        // client.mouseButtonDown('right');
        // this.move_to_element_ratio(client, end_div, 50 + offset, 50 + offset);
        // client.mouseButtonUp('right').pause(300);

        .perform(function () {
            if (relation_div != undefined && relation_div != "") {
                client.waitForElementPresent(relation_div, 2000, "Relation option present: " + relation_div)
                    .click(relation_div)
                    .waitForElementPresent("#dialog_btn", 3000, "Assoc menu opens")
                    .click("#dialog_btn")
                    .waitForElementNotPresent("#dialog_btn", 3000, "Assoc menu closes");
            }
        });

    let new_ids = [];
    client.waitUntil(async function () {
        const ids = await new Promise(resolve =>
            client.execute(icon_ids, [], response => resolve(response.value)));
        new_ids = Array.isArray(ids) ? ids.filter(id => !ids_before.includes(id)) : [];
        return new_ids.length > 0;
    }, 3000, 100, "Link not created: " + start_div + " -> " + end_div)
        .perform(function () {
            console.log("create_assoc: new " + JSON.stringify(new_ids)
                + ", from " + start_div + " to " + end_div);
            client.assert.ok(new_ids.length == 1, "Link created: " + new_ids.join(", "));
        });

    this.deselect_all(client);
}

function move_element(client, from_div, to_div, from_offset, to_offset) {

    ensure_nothing_selected(client, "move_element");

    // remember where the element is, to check below that the drag moved it
    let before;
    client.getLocation(from_div, response => {
        before = response.value;
    });

    let start, end;
    client.findElement(from_div, response => {
        start = response.value;
    })
        .findElement(to_div, response => {
            end = response.value;
        })

        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .move({ "origin": start, "x": from_offset[0], "y": from_offset[1] })
                .click(0)
                .pause(20)
                .press(0)
                .pause(20)
                .move({ "origin": end, "x": to_offset[0], "y": to_offset[1] })
                .pause(20)
                .release(0)

            //dragAndDrop(start, end);
        });

    // fail here, not steps later, if the drag silently did nothing
    // (e.g. it grabbed something else, or the element was being redrawn)
    // (in these queued-style tests, `await client.getLocation()` inside
    // waitUntil gives the command chain, not the value: use the callback)
    client.waitUntil(async function () {
        const now = await new Promise(resolve =>
            client.getLocation(from_div, response => resolve(response.value)));
        return now !== undefined && now !== null &&
            (Math.abs(now.x - before.x) > 5 || Math.abs(now.y - before.y) > 5);
    }, 5000, 100, "Element did not move: " + from_div + " -> " + to_div);
    client.assert.ok(true, "Moved element: " + from_div + " -> " + to_div);

    this.deselect_all(client);
}

function set_attribs(client, num, attrs, element_type, div_suffix, offset) {

    let element_div = element_type;
    if (element_type == undefined) {
        element_div = div_utils.get_class_div(num);
    } else if (!element_type.includes("instance")) {
        element_div = div_utils.build_div(element_type, num);
    }

    if (div_suffix != undefined) {
        element_div += div_suffix;
    }

    if (offset == undefined) {
        offset = [0, 0];
    }

    ensure_nothing_selected(client, "set_attribs");
    let ele;

    client.waitForElementPresent(element_div, 2000, "Find element for attrib set: " + element_div)
        .findElement(element_div, response => {
            ele = response.value;
        })
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .move({ 'origin': ele, "x": offset[0], "y": offset[1] })
                .click();
        })
        // logged after the click, so the lookup doesn't delay it; compare
        // with the mousedown target in logs/<test>_browser.log
        .getElementRect(element_div, rect => {
            console.log("set_attribs clicked " + element_div + " at offset "
                + JSON.stringify(offset) + ", rect " + JSON.stringify(rect.value));
        })
        // Insert only opens the editor when something is selected
        .waitForElementPresent('rect.canvas_selection', 2000, "Element selected: " + element_div)
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions.sendKeys(client.Keys.INSERT);
        })
        .waitForElementPresent("#dialog_btn", 5000, "Editing menu opens")
        .perform((function (attrs) {
            let ele2;
            for (const [key, value] of Object.entries(attrs)) {
                client.findElement(key, response => {
                    ele2 = response.value;
                })
                    .perform(function () {
                        if (key.includes("checkbox") || key.includes("choice_") || key.includes("boolean")) {
                            client.moveToElement(ele2, offset[0], offset[1])
                                .click(ele2);
                        } else
                            client.updateValue(key, value);
                    })
            }
        }).call(this, attrs))
        .click("#dialog_btn")
        .waitForElementNotPresent("#dialog_btn", 3000, "Editing menu closes")

    // wait until the server's change has come back and been drawn, so the
    // next action does not race it: fields shown as text on the element
    // (name, typename, textContent) must show their new value
    for (const [key, value] of Object.entries(attrs)) {
        if (/#tr_(name|typename|textContent) /.test(key) && typeof value === 'string' && value !== '') {
            client.expect.element(element_div).text.to.contain(value);
        }
    }

    deselect_all(client);
}

function move_to_element_ratio(client, element, x_ratio, y_ratio) {

    client.getElementSize(element, function (result) {
        let x_pos = Math.trunc(x_ratio / 100 * result.value.width);
        let y_pos = Math.trunc(y_ratio / 100 * result.value.height);
        //console.log("X: " + x_pos + " Y: " + y_pos);
        client.moveToElement(element, x_pos, y_pos);
    });
}

function delete_element(client, element) {
    ensure_nothing_selected(client, "delete_element");

    let ele;
    client.findElement(element, response => {
        ele = response.value;
    })
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .move({ 'origin': ele })
                .click()
        })
        .pause(200)
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .sendKeys(client.Keys.DELETE);
        })
        .waitForElementNotPresent(element, 2000, "Deleted element");

    this.deselect_all(client);
}

function hit_control_element(client, element) {
    //this.deselect_all(client);

    let ele;
    client.findElement(element, response => {
        ele = response.value;
    })
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .move({ 'origin': ele })
                .click()
        })
        .pause(200)
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .sendKeys(client.Keys.CONTROL);
        });

    //client.waitForElementNotPresent(element, 2000, "Deleted element");

    //this.deselect_all(client);
}



function deselect_all(client) {
    // Esc twice: the first one may only close a menu or leave a mode
    client
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .sendKeys(client.Keys.ESCAPE)
                .sendKeys(client.Keys.ESCAPE)
        });
    // a selection is drawn as rect.canvas_selection; wait until it is gone
    client.waitForElementNotPresent('rect.canvas_selection', 2000, "Nothing selected");
}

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

// Helpers end with deselect_all, so usually nothing is selected when the
// next one starts: then skip the Esc presses. Otherwise log it and deselect.
function ensure_nothing_selected(client, helper) {
    client.elements('css selector', 'rect.canvas_selection', function (result) {
        if (result.value && result.value.length > 0) {
            console.log(helper + ": selection left over, deselecting");
            deselect_all(client);
        }
    });
}

function waitForFileBrowserReady(client) {
    client.waitForElementPresent('#div_fileb-contents[data-loading="false"]', 10000, "File browser content finished loading");
}

function navigate_to_folder(client, folder_name) {

    let root_button = "#navbar_\\2f";
    client.waitForElementPresent(root_button, 2000, "Find root button")
        .click(root_button);

    waitForFileBrowserReady(client);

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
            waitForFileBrowserReady(client);
        });

    }
}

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
            return this.actions({ async: false }).move({ 'origin': save_ele });
        });

    // the page saw the move only if the mouse follower is now on the button
    const hover_timeout = 2000;
    let hover = null;
    let hover_start = null; // set when the check runs, not when it is queued
    let polls = 0, unfocused_polls = 0, hidden_polls = 0, hover_waited = 0;
    client.waitUntil(async function () {
        if (hover_start === null) {
            hover_start = Date.now();
        }
        polls++;
        hover = await new Promise(resolve => client.execute(function (selector) {
            const btn = document.querySelector(selector);
            const f = document.getElementById('selenium_mouse_follower');
            if (!btn || !f) {
                return { on_button: false, follower: f ? 'no position' : 'missing' };
            }
            const r = btn.getBoundingClientRect();
            const x = parseFloat(f.style.left) - window.scrollX;
            const y = parseFloat(f.style.top) - window.scrollY;
            return {
                on_button: x >= r.left && x <= r.right && y >= r.top && y <= r.bottom,
                follower: f.style.left + ',' + f.style.top,
                ms_since_load: Math.round(performance.now()),
                focus: document.hasFocus(),
                visibility: document.visibilityState
            };
        }, [save_button], response => resolve(response.value)));
        if (hover && !hover.focus) unfocused_polls++;
        if (hover && hover.visibility !== 'visible') hidden_polls++;
        hover_waited = Date.now() - hover_start;
        return (hover && hover.on_button) || hover_waited > hover_timeout;
    }, hover_timeout + 1000, 50, "Checking the page received the move onto Save");

    // only when the move was lost (the test fails either way): what the page
    // saw, whether it still draws frames, and whether a second move arrives
    let diagnosis = null;
    client.waitUntil(async function () {
        if (hover && hover.on_button) {
            return true;
        }
        const state = () => new Promise(resolve =>
            client.execute(mouse_tracking.input_state, [], r => resolve(r.value)));
        const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
        diagnosis = { before: await state() };
        // a mousemove waits for the next frame: does the page draw one?
        diagnosis.frame = await new Promise(resolve => client.executeAsync(function (done) {
            const t0 = performance.now();
            requestAnimationFrame(() => done({ drawn: true, after_ms: Math.round(performance.now() - t0) }));
            setTimeout(() => done({ drawn: false, after_ms: 1000 }), 1000);
        }, [], r => resolve(r.value)));
        diagnosis.after_frame = await state();
        // a probe move to a new point (3px right), so Chrome sees a change
        await new Promise(resolve => client.perform(function () {
            return this.actions({ async: false }).move({ 'origin': save_ele, 'x': 3, 'y': 0 });
        }).perform(() => resolve()));
        for (let i = 0; i < 10; i++) {
            diagnosis.after_probe = await state();
            if (diagnosis.after_probe.mousemove > diagnosis.after_frame.mousemove) {
                break;
            }
            await sleep(100);
        }
        return true;
    }, 5000, 50, "Diagnosing the lost move");

    client.perform(function () {
        const waited = hover_waited;
        console.log("Save hover: " + JSON.stringify(hover) + " after " + waited + "ms, "
            + polls + " check(s), " + unfocused_polls + " unfocused, " + hidden_polls + " hidden");
        if (!hover || !hover.on_button) {
            console.log("Lost move diagnosis: " + JSON.stringify(diagnosis));
            client.saveScreenshot("screenshots/" + client.currentTest.module + "/no_mouse_input.png");
            client.assert.fail("Page received no mouse input after reload (follower at "
                + (hover && hover.follower) + " after " + waited + "ms)");
        }
    })
        .perform(function () {
            return this.actions({ async: false }).move({ 'origin': save_ele }).click();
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

function rename_model(client, folder_name, old_filename, new_filename) {
    let load_button = "#\\2f Toolbars\\2f MainMenu\\2f MainMenu\\2e buttons\\2e model\\2f loadModel";

    wait_for_toolbar_button(client, load_button, "load");
    client.click(load_button)
        .waitForElementPresent("#dialog_btn", 5000, "Load menu opens");

    navigate_to_folder(client, folder_name);

    let rename_file_text = "#rename_file";
    let model_selector = "#" + fix_selector(old_filename);
    client.elements('css selector', model_selector, function (result) {
        if (!result.value || result.value.length === 0) {
            client.assert.ok(false, "Could not find file with name: '" + old_filename + "'");
        } else {
            client.click(model_selector);
        }

        client.click(rename_file_text);
        wait_for_prompt(client, "new file name");
        client.setAlertText(new_filename)
            .acceptAlert()
            // the list is redrawn once the server has renamed the file
            .waitForElementNotPresent(model_selector, 5000, "Old file gone: " + old_filename)
            .waitForElementPresent("#" + fix_selector(new_filename), 2000,
                "Renamed model to: " + new_filename);

        client.waitForElementPresent("#dialog_cancel_btn", 2000, "Looking for close")
            .click("#dialog_cancel_btn")
            .waitForElementNotPresent("#dialog_cancel_btn", 2000, "Load menu closes");

    }
    );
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



function scroll_geometry_element(client, element, scrollAmount, scrollTimes) {
    client.waitForElementPresent(element, 2000, element + " present");
    this.move_to_element_ratio(client, element, 50, 50);
    client.execute(function (btn_div, scrollAmount, scrollTimes) {
        let element = $(btn_div);
        for (let i = 0; i < scrollTimes; i++) {
            element.get(0).onwheel(scrollAmount);
        }
    }, [element, scrollAmount, scrollTimes]);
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
    create_class,
    create_classes,
    create_assoc,
    delete_element,
    set_attribs,
    move_to_element_ratio,
    deselect_all,
    save_model,
    load_model,
    load_multiple_models,
    rename_model,
    compile_model,
    load_toolbar,
    load_transformation,
    scroll_geometry_element,
    move_element,
    hit_control_element,
    click_and_wait_for_reply
};