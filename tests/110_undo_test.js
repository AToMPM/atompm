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


};