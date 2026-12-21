// Exports the metamodel and the model built by test 060 to Ecore, with the
// buttons of the Ecore toolbar. run_tests.sh runs 060 first if needed.

const fs = require('fs');
const user_utils = require('./user_utils');
const model_utils = require('./model_utils');
const { wait_for_toolbar_button, click_and_wait_for_reply } = require('./page_utils');
const mouse_tracking = require('./mouse_tracking.js');

const ecore_dir = './exported_to_ecore/';
const metamodel_export = ecore_dir + 'autotestMetamodel.ecore';
const model_export = ecore_dir + 'autotest_instanceModel.xmi';

const toolbar = '/Toolbars/Ecore/Export2Ecore.buttons.model';
const toolbar_buttons = "#\\2f Toolbars\\2f Ecore\\2f Export2Ecore\\2e buttons\\2e model\\2f ";

// Load a model, press an export button, and accept the dialog's default names.
// The server replies after it has written the file.
function export_model(client, model_name, button, plugin) {
    model_utils.load_model(client, "autotest", model_name);
    // the dialog's default names come from the loaded model
    client.expect.title().to.contain(model_name).before(10000);

    model_utils.load_toolbar(client, [toolbar]);
    wait_for_toolbar_button(client, toolbar_buttons + button, button);
    client.click(toolbar_buttons + button)
        .waitForElementVisible("#dialog_btn", 2000, button + " dialog opens");
    click_and_wait_for_reply(client, "#dialog_btn", '/plugins/' + plugin + '/', 5000,
        button + " replied");
    client.waitForElementNotPresent("#dialog_btn", 2000, button + " dialog closes");
}

function check_export(client, path, expected) {
    client.perform(function () {
        const exists = fs.existsSync(path);
        client.assert.ok(exists, "Exported file exists: " + path);
        const contents = exists ? fs.readFileSync(path, 'utf8') : '';
        for (const text of expected) {
            client.assert.ok(contents.includes(text), "Exported file contains: " + text);
        }
        client.assert.ok(!contents.includes('undefined'), "Exported file has no undefined values");
    });
}

module.exports = {
    // Remove what an earlier run exported. The folder goes too, unless it holds
    // other exports, so that the server has to create it as on a new install.
    before: function () {
        fs.rmSync(metamodel_export, { force: true });
        fs.rmSync(model_export, { force: true });
        if (fs.existsSync(ecore_dir) && fs.readdirSync(ecore_dir).length === 0) {
            fs.rmdirSync(ecore_dir);
        }
    },

    beforeEach: async function (client) {
        await user_utils.open_atompm(client);
        mouse_tracking.track_mouse(client);
    },

    'Login': async function (client) {
        await user_utils.login(client);
    },

    'Export metamodel': function (client) {
        export_model(client, "autotest.model", "ExportMM2Ecore", "exportMM2Ecore");

        const classes = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']
            .map(letter => 'xsi:type="ecore:EClass" name="Class' + letter + '"');
        check_export(client, metamodel_export,
            [...classes, 'name="testAssoc" eType="#//ClassB"',
                'name="file_html" eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"',
                '<eLiterals name="Red"/>', '<eLiterals name="Green" value="1"/>',
                '<eLiterals name="Blue" value="2"/>', '</ecore:EPackage>']);
    },

    'Export model': function (client) {
        export_model(client, "autotest_instance.model", "ExportM2Ecore", "exportM2Ecore");

        check_export(client, model_export,
            ['<ClassALink test="hello">', '<ClassILink int="123" string="bonjour"',
                '<self int="123" string="bonjour"', '</autotest_instanceRoot>']);
    },
};
