let user_utils = require('./user_utils');
let canvas_utils = require('./canvas_utils');
let model_utils = require('./model_utils');
const mouse_tracking = require("./mouse_tracking");

module.exports = {

    beforeEach: async function (client) {
        await user_utils.open_atompm(client);
        mouse_tracking.track_mouse(client);
    },

    'Login': async function (client) {
        await user_utils.login(client);
    },

    'Check undo and redo of deletion': async function (client) {
        let filename = '/Formalisms/__LanguageSyntax__/SimpleClassDiagram/SimpleClassDiagram.umlIcons.metamodel';
        model_utils.load_toolbar(client, [filename]);

        let classIcon = "#\\/Formalisms\\/__LanguageSyntax__\\/SimpleClassDiagram\\/SimpleClassDiagram\\.umlIcons\\.metamodel\\/ClassIcon";
        client
            .waitForElementPresent(classIcon, 2000, "Check for class icon...")
            .click(classIcon);

        //BUILD CLASS
        let class_div = await canvas_utils.create_class(client, 50, 200, 0);

        //DELETE CLASS
        await canvas_utils.delete_element(client, class_div);

        //CHECK FOR PRESENCE
        client.waitForElementNotPresent(class_div, 1000, "Class deleted");

        //UNDO
        let undoBtn = "#\\/Toolbars\\/MainMenu\\/MainMenu\\.buttons\\.model\\/undo";
        client.waitForElementPresent(undoBtn, 2000, "Check for undo button...");
        client.click(undoBtn);
        client.waitForElementPresent(class_div, 1000, "Class restored");

        //REDO
        let redoBtn = "#\\/Toolbars\\/MainMenu\\/MainMenu\\.buttons\\.model\\/redo";
        client.waitForElementPresent(redoBtn, 2000, "Check for redo button...");
        client.click(redoBtn);
        client.waitForElementNotPresent(class_div, 1000, "Class deleted again by redo");

        //UNDO THE REDO
        client.click(undoBtn);
        client.waitForElementPresent(class_div, 1000, "Class restored for second time");

        //SECOND DELETE
        await canvas_utils.delete_element(client, class_div);

        //SECOND CHECK FOR PRESENCE
        client.waitForElementNotPresent(class_div, 1000, "Class deleted for second time")
    },

    'Copy and paste two linked classes': function (client) {
        const formalism = '/Formalisms/__LanguageSyntax__/SimpleClassDiagram/SimpleClassDiagram.umlIcons.metamodel';
        const class_icon = "#\\/Formalisms\\/__LanguageSyntax__\\/SimpleClassDiagram\\/SimpleClassDiagram\\.umlIcons\\.metamodel\\/ClassIcon";
        const main_menu = "#\\/Toolbars\\/MainMenu\\/MainMenu\\.buttons\\.model\\/";
        const name_field = "#tr_name > td:nth-child(2) > textarea";
        const classes = '[id*="umlIcons/ClassIcon/"][id$=".instance"]';
        const links = '[id*="umlIcons/AssociationLink/"][id$=".instance"]';

        model_utils.load_toolbar(client, [formalism]);
        client.waitForElementPresent(class_icon, 2000, "Check for class icon...")
            .click(class_icon);

        const first = canvas_utils.create_class(client, 100, 200, 0);
        const second = canvas_utils.create_class(client, 400, 200, 1);
        canvas_utils.set_attribs(client, 0, { [name_field]: "ClassA" });
        canvas_utils.set_attribs(client, 1, { [name_field]: "ClassB" });
        canvas_utils.create_assoc(client, first, second,
            "#div_dialog_0 > select > option:nth-child(1)", [3, 5], [4, 5]);

        canvas_utils.select_area(client, 50, 150, 700, 450);
        client.click(main_menu + "copy");
        // nothing on the page shows that the copy is done
        client.waitUntil(async function () {
            // the value is only in the callback, see move_element
            return await new Promise(resolve =>
                client.execute(function () {
                    return window.localStorage.getItem('clipboard') !== null;
                }, [], response => resolve(response.value === true)));
        }, 5000, 100, "Nothing copied");
        canvas_utils.deselect_all(client);

        client.click(main_menu + "paste");
        client.expect.elements(classes).count.to.equal(4).before(5000);
        client.expect.elements(links).count.to.equal(2).before(5000);
        for (const name of ["ClassA", "ClassB"]) {
            client.elements('xpath', "//*[contains(@id, 'umlIcons/ClassIcon/')][contains(., '" + name + "')]",
                result => client.assert.equal(result.value.length, 2, "Two classes are called " + name));
        }

        // the pasted elements are selected, so Delete removes only them
        client.waitForElementPresent('rect.canvas_selection', 5000, "Pasted elements selected")
            .perform(function () {
                return this.actions({ async: false }).sendKeys(client.Keys.DELETE);
            });
        client.expect.elements(classes).count.to.equal(2).before(5000);
        client.expect.elements(links).count.to.equal(1).before(5000);
        client.waitForElementPresent(first, 1000, "First copied class is still there")
            .waitForElementPresent(second, 1000, "Second copied class is still there");
    },

    'One undo reverts one edit after undoing an edit without a change': function (client) {
        const formalism = '/Formalisms/__LanguageSyntax__/SimpleClassDiagram/SimpleClassDiagram.umlIcons.metamodel';
        const class_icon = "#\\/Formalisms\\/__LanguageSyntax__\\/SimpleClassDiagram\\/SimpleClassDiagram\\.umlIcons\\.metamodel\\/ClassIcon";
        const undo_btn = "#\\/Toolbars\\/MainMenu\\/MainMenu\\.buttons\\.model\\/undo";
        const name_field = "#tr_name > td:nth-child(2) > textarea";
        const label = { locateStrategy: 'xpath', selector: "//*[local-name()='tspan' and text()='ClassA']" };
        const editor = '[id^="div_dialog_"] textarea';

        model_utils.load_toolbar(client, [formalism]);
        client.waitForElementPresent(class_icon, 2000, "Check for class icon...")
            .click(class_icon);

        const first = canvas_utils.create_class(client, 100, 200, 0);
        canvas_utils.set_attribs(client, 0, { [name_field]: "ClassA" });

        // Shift + middle click on the name opens the text editor: enter
        // the same name again, and undo that
        let target;
        client.waitForElementVisible(label, 5000, "Name is visible")
            .findElement(label, result => { target = result.value; })
            .perform(function () {
                return this.actions({ async: false })
                    .keyDown(client.Keys.SHIFT).move({ origin: target, duration: 20 })
                    .press(1).release(1).keyUp(client.Keys.SHIFT);
            })
            .waitForElementVisible(editor, 5000, "Text editor opens")
            .assert.valueEquals(editor, "ClassA")
            .updateValue(editor, "ClassA")
            .click("#dialog_btn")
            .waitForElementNotPresent(editor, 5000, "Text editor closes");
        // nothing on the page shows that this edit, or its undo, is done
        client.pause(500);
        client.click(undo_btn);
        client.pause(500);

        const second = canvas_utils.create_class(client, 400, 200, 1);
        client.click(undo_btn);
        client.waitForElementNotPresent(second, 2000, "Second class undone");
        client.pause(500);
        // the canvas can still show the old name, so look in the edit dialog
        client.click(first)
            .waitForElementPresent('rect.canvas_selection', 2000, "First class selected")
            .perform(function () {
                return this.actions({ async: false }).sendKeys(client.Keys.INSERT);
            })
            .waitForElementVisible(name_field, 5000, "Editing menu opens")
            .assert.valueEquals(name_field, "ClassA", "First class keeps its name");
    },


};