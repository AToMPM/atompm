const fs = require('fs');
let user_utils = require('./user_utils');
let model_utils = require('./model_utils');
let file_dialog_utils = require('./file_dialog_utils');
let mouse_tracking = require('./mouse_tracking.js');

module.exports = {
    beforeEach: async function (client) {
        await user_utils.open_atompm(client);
        mouse_tracking.track_mouse(client);
    },

    'Login': async function (client) {
        await user_utils.login(client);
    },

    'Load model': function (client) {

        let filename = 'Formalisms/ClassicDEVS/ClassicDEVS.model';
        model_utils.load_multiple_models(client, [filename]);
    },

    // must not crash the server
    'Load corrupted model': function (client) {
        const filename = '/Formalisms/ClassicDEVS/ClassicDEVS.model';
        const text = fs.readFileSync('./users/testuser' + filename, 'utf8');
        fs.writeFileSync('./users/testuser/corrupted.model', text.slice(0, text.length / 2));

        client.execute(name => _loadModel(name), ['/corrupted.model'])
            .waitForElementVisible('#dialog_btn', 5000, 'Error dialog opens')
            .assert.textContains('#div_dialog_0', 'not a valid model file')
            .click('#dialog_btn')
            .waitForElementNotPresent('#dialog_btn', 2000, 'Error dialog closes');
        model_utils.load_multiple_models(client, [filename]);
    },

    'Edit SVG text on the canvas': function (client) {
        const label = {locateStrategy: 'xpath', selector: "//*[local-name()='tspan' and text()='BaseDEVS']"};
        const editor = '[id^="div_dialog_"] textarea';
        const updated = 'RenamedBaseDEVS';
        let target;

        model_utils.load_multiple_models(client, ['Formalisms/ClassicDEVS/ClassicDEVS.model']);
        client.waitForElementVisible(label, 5000, 'Original SVG label is visible')
            .findElement(label, result => { target = result.value; })
            .perform(function () {
                return this.actions({async: false})
                    .keyDown(client.Keys.SHIFT).move({origin: target, duration: 20})
                    .press(1).release(1).keyUp(client.Keys.SHIFT);
            })
            .waitForElementVisible(editor, 5000, 'Shift+middle-click opens the text editor')
            .assert.valueEquals(editor, 'BaseDEVS')
            .updateValue(editor, updated)
            .click('#dialog_btn')
            .waitForElementNotPresent(editor, 5000, 'Text editor closes on OK')
            .waitForElementVisible({locateStrategy: 'xpath',
                selector: "//*[local-name()='tspan' and text()='RenamedBaseDEVS']"},
                5000, 'The canvas shows the edited SVG label');
    },

    'Load and save model': function (client) {

        let filename = 'Formalisms/ClassicDEVS/ClassicDEVS.model';
        let new_filename = 'ClassicDEVS2.model';
        model_utils.load_multiple_models(client, [filename]);
        model_utils.save_model(client, "Models", new_filename)
    },

    'Load two models': function (client) {

        let filenames = [
            'Formalisms/ClassicDEVS/ClassicDEVS.model',
            'Formalisms/Annotation/AnnotationMM.model'
        ];

        model_utils.load_multiple_models(client, filenames);
    },

    // restacking the canvas for every link makes large models time out
    'Restack once per load': async function (client) {
        await client.execute(function () {
            window.times_added = new Map();
            new MutationObserver(function (records) {
                records.forEach(record => record.addedNodes.forEach(node =>
                    window.times_added.set(node, (window.times_added.get(node) || 0) + 1)));
            }).observe(__canvas.canvas, {childList: true});
        });

        await model_utils.load_model(client, 'Formalisms/Pacman', 'PacmanSimple.model');
        await client.waitUntil(async function () {
            return await client.execute(function () {
                return Object.keys(__icons).length === 185 && Object.keys(__edges).length === 262;
            });
        }, 15000, 100, 'Model has all its icons and links');

        // restacking per link would add each element over 262 times
        const [elements, most_added] = await client.execute(function () {
            return [window.times_added.size, Math.max(...window.times_added.values())];
        });
        client.assert.ok(elements > 262, 'Model is drawn (' + elements + ' elements)');
        client.assert.ok(most_added < 10, 'Elements are not restacked per link (added ' + most_added + ' times at most)');
    },

    'Rename model': function (client) {

        let filename = 'Formalisms/ClassicDEVS/ClassicDEVS.model';
        let old_filename = 'Test.model';
        let new_filename = 'Test2.model';
        model_utils.load_multiple_models(client, [filename]);
        model_utils.save_model(client, "~", old_filename);
        // the file window lists the files only once, when it opens
        client.waitUntil(() => fs.existsSync('./users/testuser/' + old_filename), 5000, 50,
            "Model saved");

        file_dialog_utils.open_file_dialog(client, "~");
        file_dialog_utils.rename_file(client, old_filename, new_filename);
        file_dialog_utils.close_file_dialog(client);

        // the renamed file opens
        model_utils.load_model(client, "~", new_filename);
        client.expect.title().to.contain(new_filename).before(5000);
    },

    // uses Test2.model and Models/ClassicDEVS2.model from the tests above
    'Move and delete models': function (client) {
        file_dialog_utils.open_file_dialog(client, "Models");
        file_dialog_utils.rename_file(client, 'ClassicDEVS2.model', 'Test2.model', "/Models/");

        // a move must not replace the file in the other folder
        file_dialog_utils.navigate_to_folder(client, "~");
        file_dialog_utils.move_file_refused(client, 'Test2.model', "/Models/");

        // with that file deleted, it can be moved there
        file_dialog_utils.navigate_to_folder(client, "Models");
        file_dialog_utils.delete_file(client, 'Test2.model', "/Models/");
        file_dialog_utils.navigate_to_folder(client, "~");
        file_dialog_utils.move_file(client, 'Test2.model', "/Models/");

        // delete it too, with a file of that name already in the trash
        file_dialog_utils.navigate_to_folder(client, "Models");
        file_dialog_utils.delete_file(client, 'Test2.model', "/Models/");
        file_dialog_utils.close_file_dialog(client);
    },

    'Rename, move and delete folders': function (client) {
        const { open_file_dialog, close_file_dialog, navigate_to_folder, move_file,
            folder_action, expect_file, expect_no_file } = file_dialog_utils;
        const model = 'AnnotationMM.model';

        // navigating to a missing folder creates it
        open_file_dialog(client, "FolderA");
        navigate_to_folder(client, "FolderB");
        navigate_to_folder(client, "Formalisms/Annotation");
        move_file(client, model, "/FolderA/", "/Formalisms/Annotation/");

        // the dialog follows a renamed or moved folder
        navigate_to_folder(client, "FolderA");
        folder_action(client, "#rename_folder", "FolderB", "FolderB already exists");
        folder_action(client, "#rename_folder", "FolderC", "renamed /FolderA/ to /FolderC/");
        expect_file(client, model);
        folder_action(client, "#move_folder", "/FolderB/", "moved /FolderC/ to /FolderB/");
        expect_file(client, model);

        // a move must not replace the folder of that name in the other folder
        navigate_to_folder(client, "FolderC");
        folder_action(client, "#move_folder", "/FolderB/", "FolderC already exists");

        // moving a folder to where it already is keeps it
        navigate_to_folder(client, "FolderB/FolderC");
        folder_action(client, "#move_folder", "/FolderB/", "moved /FolderB/FolderC/ to /FolderB/");

        // reopen the dialog, to get the list of files from the server again
        close_file_dialog(client);
        open_file_dialog(client, "FolderB/FolderC");
        expect_file(client, model);

        folder_action(client, "#delete_folder", undefined, "deleted /FolderB/FolderC/");
        close_file_dialog(client);
        open_file_dialog(client, "FolderB");
        expect_no_file(client, "FolderC");
        close_file_dialog(client);
    },
};
