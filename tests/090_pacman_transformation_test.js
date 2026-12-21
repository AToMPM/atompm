let user_utils = require('./user_utils');
let model_utils = require('./model_utils');
let mouse_tracking = require('./mouse_tracking.js');

module.exports = {

    beforeEach: async function (client) {
        await user_utils.open_atompm(client);
        mouse_tracking.track_mouse(client);
    },

    'Login': async function (client) {
        await user_utils.login(client);
    },

    'Execute Transformation': function (client) {
        model_utils.load_model(client, "Formalisms/Pacman", "sample.model");

        model_utils.load_transformation(client, "Formalisms/Pacman/OpSem", "T_Pacman_Simulation.model");

        let run_button = "#\\2f Toolbars\\2f TransformationController\\2f TransformationController\\2e buttons\\2e model\\2f play";
        let pacman = "//*[@id=\"/Formalisms/Pacman/Pacman.defaultIcons/PacmanIcon/55.instance\"]";
        client.waitForElementPresent("xpath", pacman, 5000, "Pacman present");

        client.click(run_button);
        client.waitForElementNotPresent("xpath", pacman, 60000, "Pacman killed");

    },



};

