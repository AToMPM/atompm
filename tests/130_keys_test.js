// Checks what the keyboard does on the canvas and in dialogs, in particular
// that shortcuts like Ctrl+C aren't taken for commands on the canvas.

const user_utils = require('./user_utils');
const canvas_utils = require('./canvas_utils');
const model_utils = require('./model_utils');
const div_utils = require('./div_utils');
const mouse_tracking = require('./mouse_tracking');
const { navigate_to_folder } = require('./file_dialog_utils');
const { wait_for_toolbar_button } = require('./page_utils');

const selection = 'rect.canvas_selection';
const geometry_controls = '#div_geom_ctrls';
const name_field = "#tr_name > td:nth-child(2) > textarea";
const cancel_button = '#dialog_cancel_btn';
const collab_button = "#\\2f Toolbars\\2f MainMenu\\2f MainMenu\\2e buttons\\2e model\\2f collab";

const class_toolbar = '/Formalisms/__LanguageSyntax__/SimpleClassDiagram/SimpleClassDiagram.umlIcons.metamodel';
const class_button = "#\\2f Formalisms\\2f __LanguageSyntax__\\2f SimpleClassDiagram\\2f SimpleClassDiagram\\2e umlIcons\\2e metamodel\\2f ClassIcon";
const rule_toolbar = '/Formalisms/__Transformations__/Transformation/MoTif.defaultIcons.metamodel';
const rule_button = "#\\2f Formalisms\\2f __Transformations__\\2f Transformation\\2f MoTif\\2e defaultIcons\\2e metamodel\\2f ARuleIcon";
const rule_type = "#\\2f Formalisms\\2f __Transformations__\\2f Transformation\\2f MoTif\\2e defaultIcons\\2f ARuleIcon\\2f ";

function act(client, add_actions) {
    client.perform(function () {
        return add_actions(this.actions({ async: false }));
    });
}

function press(client, key) {
    act(client, actions => actions.sendKeys(key));
}

function press_with(client, modifier, key) {
    act(client, actions => actions.keyDown(modifier).sendKeys(key).keyUp(modifier));
}

function load_toolbar(client, toolbar, button) {
    model_utils.load_toolbar(client, [toolbar]);
    client.waitForElementPresent(button, 2000, "Toolbar button present")
        .click(button);
}

function select(client, element) {
    client.click(element)
        .waitForElementPresent(selection, 2000, "Element selected");
}

// Insert opens the editor only if something is selected
function open_editor(client, field, message) {
    press(client, client.Keys.INSERT);
    client.waitForElementPresent(field, 2000, message);
}

function close_editor(client) {
    client.click(cancel_button)
        .waitForElementNotPresent("#dialog_btn", 2000, "Editing menu closes");
}

module.exports = {

    beforeEach: async function (client) {
        await user_utils.open_atompm(client);
        mouse_tracking.track_mouse(client);
    },

    'Login': async function (client) {
        await user_utils.login(client);
    },

    'Keys that delete': function (client) {
        load_toolbar(client, class_toolbar, class_button);
        const class_div = canvas_utils.create_class(client, 50, 200, 0);
        select(client, class_div);

        // Cmd, or the Windows key, does nothing
        press(client, client.Keys.META);
        open_editor(client, name_field, "Class still selected after Cmd: editing menu opens");

        // in a text field, Backspace only edits the text
        client.updateValue(name_field, 'ab').click(name_field);
        press(client, client.Keys.END);
        press(client, client.Keys.BACK_SPACE);
        client.expect.element(name_field).value.to.equal('a');
        close_editor(client);
        client.assert.elementPresent(class_div, "Class not deleted by Backspace in a text field")
            .waitForElementPresent(selection, 2000, "Class still selected");

        press(client, client.Keys.BACK_SPACE);
        client.waitForElementNotPresent(class_div, 2000, "Class deleted by Backspace");
    },

    'Ctrl, alone and in shortcuts': function (client) {
        load_toolbar(client, class_toolbar, class_button);
        select(client, canvas_utils.create_class(client, 50, 200, 0));

        press_with(client, client.Keys.CONTROL, 'c');
        client.verify.not.visible(geometry_controls, "Ctrl+C doesn't open the geometry controls");
        press(client, client.Keys.ALT);

        press(client, client.Keys.CONTROL);
        client.waitForElementVisible(geometry_controls, 2000, "Ctrl opens the geometry controls");
    },

    'Shift, alone and in combinations': function (client) {
        load_toolbar(client, class_toolbar, class_button);
        const first = canvas_utils.create_class(client, 100, 200, 0);
        const second = canvas_utils.create_class(client, 400, 200, 1);
        canvas_utils.create_assoc(client, first, second,
            "#div_dialog_0 > select > option:nth-child(1)", [3, 5], [4, 5]);

        canvas_utils.select_area(client, 60, 160, 700, 400);
        press_with(client, client.Keys.SHIFT, 'a');
        client.verify.elementPresent(selection, "Shift+A doesn't start editing the link's path");

        press(client, client.Keys.SHIFT);
        client.waitForElementNotPresent(selection, 2000, "Shift starts editing the link's path");
    },

    'Tab, pressed here and in another window': function (client) {
        load_toolbar(client, class_toolbar, class_button);
        const class_div = canvas_utils.create_class(client, 57, 207, 0);
        select(client, class_div);

        let before, atompm;
        client.getLocation(class_div, result => { before = result.value; })
            .windowHandle(result => { atompm = result.value; })
            .openNewWindow('tab');
        act(client, actions => actions.keyDown(client.Keys.TAB));
        client.perform(() => { client.switchToWindow(atompm); });
        act(client, actions => actions.keyUp(client.Keys.TAB));
        client.pause(500)
            .getLocation(class_div, result => {
                client.verify.deepStrictEqual(result.value, before, "Class not moved by a Tab pressed elsewhere");
            });

        press(client, client.Keys.TAB);
        client.waitUntil(async function () {
            const now = await new Promise(resolve =>
                client.getLocation(class_div, result => resolve(result.value)));
            return now && (now.x !== before.x || now.y !== before.y);
        }, 5000, 100, "Tab didn't snap the class to the grid");
    },

    'Enter in the share dialog': function (client) {
        load_toolbar(client, class_toolbar, class_button);
        const class_div = canvas_utils.create_class(client, 50, 200, 0);
        select(client, class_div);

        open_editor(client, name_field, "Editing menu opens");
        client.updateValue(name_field, 'copied text').click(name_field);
        press_with(client, client.Keys.CONTROL, 'a');
        press_with(client, client.Keys.CONTROL, 'c');
        close_editor(client);

        wait_for_toolbar_button(client, collab_button, "collab");
        client.click(collab_button)
            .waitForElementPresent("#modelShareLink > a", 2000, "Share links shown");
        press(client, client.Keys.ENTER);
        client.waitForElementNotPresent("#dialog_btn", 2000, "Enter closes the share dialog");

        open_editor(client, name_field, "Editing menu opens");
        client.clearValue(name_field).click(name_field);
        press_with(client, client.Keys.CONTROL, 'v');
        client.getValue(name_field, result => {
            client.verify.strictEqual(result.value, 'copied text', "Enter leaves the clipboard alone");
        });
        close_editor(client);
    },

    'Enter in a dialog on top of another': function (client) {
        const rule_field = "#tr_rule > td:nth-child(2) > textarea";
        const browse_button = "#tr_rule button";
        const file = "R_PacEat.model";
        const file_dialog = "#div_dialog_1";

        load_toolbar(client, rule_toolbar, rule_button);
        const rule_div = canvas_utils.create_class(client, 200, 200, 0, rule_type);
        select(client, rule_div);
        open_editor(client, rule_field, "Editing menu opens");

        client.getValue(rule_field, result => {
            const original = result.value;

            // Enter on Cancel cancels only the file browser. Pressing the
            // mouse on the button, but releasing it elsewhere, focuses it.
            client.click(browse_button)
                .waitForElementPresent(file_dialog, 2000, "File browser opens")
                .findElement(file_dialog + " " + cancel_button, button => {
                    act(client, actions => actions.move({ origin: button.value }).press()
                        .move({ origin: 'viewport', x: 5, y: 5 }).release());
                });
            press(client, client.Keys.ENTER);
            client.waitForElementNotPresent(file_dialog, 2000, "Enter on Cancel closes the file browser")
                .assert.elementPresent(rule_field, "Editing menu still open")
                .expect.element(rule_field).value.to.equal(original);
        });

        // Enter accepts the chosen file
        client.click(browse_button)
            .waitForElementPresent(file_dialog, 2000, "File browser opens");
        navigate_to_folder(client, "Formalisms/Pacman/OpSem");
        const file_div = "#" + div_utils.fix_selector(file);
        client.waitForElementPresent(file_div, 2000, "Rule in the file browser")
            .click(file_div);
        press(client, client.Keys.ENTER);
        client.waitForElementNotPresent(file_dialog, 2000, "Enter closes the file browser")
            .expect.element(rule_field).value.to.contain(file);
        close_editor(client);
    },

    'Move a dialog by its title': function (client) {
        const dialog = "#div_dialog_0";
        const title = dialog + " > .dialog_title";

        // drag the title and pass on how far the dialog moved
        function drag_title(target, check) {
            client.getElementRect(dialog, before => {
                client.findElement(title, element => {
                    act(client, actions => actions.move({ origin: element.value }).press()
                        .move({ duration: 100, ...target }).release()
                        // no longer follows the mouse
                        .move({ origin: 'pointer', x: 30, y: 30 }));
                });
                client.getElementRect(dialog, after => check(
                    Math.round(after.value.x - before.value.x),
                    Math.round(after.value.y - before.value.y), after.value));
            });
        }

        load_toolbar(client, class_toolbar, class_button);
        const class_div = canvas_utils.create_class(client, 200, 200, 0);
        select(client, class_div);
        open_editor(client, name_field, "Editing menu opens");
        client.updateValue(name_field, "Moved");

        drag_title({ origin: 'pointer', x: 250, y: 60 }, (dx, dy) => {
            client.verify.deepStrictEqual([dx, dy], [250, 60], "Dialog follows the mouse");
        });
        // the mouse holds the middle of the title, so its top would go out
        drag_title({ origin: 'viewport', x: 900, y: 2 }, (dx, dy, rect) => {
            client.verify.strictEqual(rect.y, 0, "Title stays inside the window");
        });

        client.expect.element(name_field).value.to.equal("Moved");
        client.click("#dialog_btn")
            .waitForElementNotPresent("#dialog_btn", 2000, "Moved dialog can be accepted");
        client.expect.element(class_div).text.to.contain("Moved");
    },

    'Click ok in a dialog on top of another': function (client) {
        const rule_field = "#tr_rule > td:nth-child(2) > textarea";
        const file = "R_PacEat.model";
        const file_dialog = "#div_dialog_1";
        const file_ok = file_dialog + " > #dialog_btn";

        load_toolbar(client, rule_toolbar, rule_button);
        const rule_div = canvas_utils.create_class(client, 200, 200, 0, rule_type);
        select(client, rule_div);
        open_editor(client, rule_field, "Editing menu opens");

        client.click("#tr_rule button")
            .waitForElementPresent(file_ok, 2000, "File browser opens");
        // the whole dialog has to fit: it can't be scrolled into view
        client.getElementRect(file_dialog, dialog => {
            client.execute("return window.innerHeight", [], height => {
                client.verify.ok(dialog.value.y >= 0
                    && dialog.value.y + dialog.value.height <= height.value,
                    "File browser is inside the window: " + JSON.stringify(dialog.value));
            });
        });
        navigate_to_folder(client, "Formalisms/Pacman/OpSem");
        const file_div = "#" + div_utils.fix_selector(file);
        client.waitForElementPresent(file_div, 2000, "Rule in the file browser")
            .click(file_div)
            .click(file_ok)
            .waitForElementNotPresent(file_dialog, 2000, "Ok closes the file browser")
            .expect.element(rule_field).value.to.contain(file);
        close_editor(client);
    },
};
