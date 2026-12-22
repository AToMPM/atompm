let user_utils = require('./user_utils');
let model_utils = require('./model_utils');
let mouse_tracking = require('./mouse_tracking.js');
let canvas_utils = require('./canvas_utils');

const new_image = "/Formalisms/Pacman/icons/pacman3d.png";
const drawn = ' image[*|href$="' + new_image + '"]';

let folder_name = "Formalisms/__LanguageSyntax__/SimpleClassDiagram";

module.exports = {
    '@disabled': false,
    beforeEach: async function (client) {
        await user_utils.open_atompm(client);
        mouse_tracking.track_mouse(client);
    },

    'Login': async function (client) {
        await user_utils.login(client);
    },

    'Compile AS': function (client) {
        let filename = 'Formalisms/__LanguageSyntax__/SimpleClassDiagram/SimpleClassDiagramMM.model';
        model_utils.load_multiple_models(client, [filename]);
        model_utils.compile_model(client, "AS", folder_name, "classDiagram.metamodel");
    },

    'Compile CS': function (client) {
        let filename = 'Formalisms/__LanguageSyntax__/SimpleClassDiagram/SimpleClassDiagram.umlIcons.model';
        model_utils.load_multiple_models(client, [filename]);
        model_utils.compile_model(client, "CS", folder_name, "classDiagram.umlIcons.metamodel");
    },

    // This model's images have a 'src' of type string, not file<...>
    'Edit and compile CS with string image paths': function (client) {
        const image_div = "#\\/Formalisms\\/__LanguageSyntax__\\/ConcreteSyntax\\/ConcreteSyntax\\.defaultIcons\\/ImageIcon\\/2\\.instance";
        const src_field = "#tr_src > td:nth-child(2) > textarea";

        model_utils.load_multiple_models(client, ['/Formalisms/Pacman/Pacman.defaultIcons.model']);
        client.waitForElementPresent(image_div + ' image[*|href$="/icons/pacman.png"]', 5000, "Old image is drawn")
            .findElement(image_div, image => {
                // off-centre: a link covers the centre
                client.perform(function () {
                    return this.actions({ async: false })
                        .move({ origin: image.value, x: -15, y: -15 }).click();
                });
            })
            .waitForElementPresent('rect.canvas_selection', 2000, "Image selected")
            .perform(function () {
                return this.actions({ async: false }).sendKeys(client.Keys.INSERT);
            })
            .waitForElementPresent(src_field, 5000, "Editing menu opens")
            .assert.not.elementPresent("#tr_src button", "Path is still a plain text field")
            .updateValue(src_field, new_image)
            .click("#dialog_btn")
            .waitForElementNotPresent("#dialog_btn", 3000, "Editing menu closes")
            .waitForElementPresent(image_div + drawn, 2000, "New image is drawn");
        canvas_utils.deselect_all(client);

        model_utils.compile_model(client, "CS", "Formalisms/Pacman", "Pacman.defaultIcons.metamodel");
    },

    'Use the icon compiled from it': function (client) {
        const pacman_button = "#\\/Formalisms\\/Pacman\\/Pacman\\.defaultIcons\\.metamodel\\/PacmanIcon";
        const pacman_type = "#\\/Formalisms\\/Pacman\\/Pacman\\.defaultIcons\\/PacmanIcon\\/";

        model_utils.load_toolbar(client, ['/Formalisms/Pacman/Pacman.defaultIcons.metamodel']);
        client.waitForElementPresent(pacman_button, 5000, "Compiled toolbar loads")
            .click(pacman_button);
        const pacman_div = canvas_utils.create_class(client, 700, 400, 0, pacman_type);
        client.waitForElementPresent(pacman_div + drawn, 2000, "Compiled icon uses the new image");
    },


};