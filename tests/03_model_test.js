let user_utils = require('./user_utils');
let model_building_utils = require('./model_building_utils');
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
        model_building_utils.load_multiple_models(client, [filename]);
    },

    'Load and save model': function (client) {

        let filename = 'Formalisms/ClassicDEVS/ClassicDEVS.model';
        let new_filename = 'ClassicDEVS2.model';
        model_building_utils.load_multiple_models(client, [filename]);
        model_building_utils.save_model(client, "Models", new_filename)
    },

    'Load two models': function (client) {

        let filenames = [
            'Formalisms/ClassicDEVS/ClassicDEVS.model',
            'Formalisms/Annotation/AnnotationMM.model'
        ];

        model_building_utils.load_multiple_models(client, filenames);
    },

    'Rename model': function (client) {

        let filename = 'Formalisms/ClassicDEVS/ClassicDEVS.model';
        let old_filename = 'Test.model';
        let new_filename = 'Test2.model';
        model_building_utils.load_multiple_models(client, [filename]);
        model_building_utils.save_model(client, "~", old_filename);

        model_building_utils.open_file_dialog(client, "~");
        model_building_utils.rename_file(client, old_filename, new_filename);
        model_building_utils.close_file_dialog(client);

        // the renamed file opens
        model_building_utils.load_model(client, "~", new_filename);
        client.expect.title().to.contain(new_filename).before(5000);
    },

    // uses Test2.model and Models/ClassicDEVS2.model from the tests above
    'Move and delete models': function (client) {
        model_building_utils.open_file_dialog(client, "Models");
        model_building_utils.rename_file(client, 'ClassicDEVS2.model', 'Test2.model', "/Models/");

        // a move must not replace the file in the other folder
        model_building_utils.navigate_to_folder(client, "~");
        model_building_utils.move_file_refused(client, 'Test2.model', "/Models/");

        // with that file deleted, it can be moved there
        model_building_utils.navigate_to_folder(client, "Models");
        model_building_utils.delete_file(client, 'Test2.model', "/Models/");
        model_building_utils.navigate_to_folder(client, "~");
        model_building_utils.move_file(client, 'Test2.model', "/Models/");

        // delete it too, with a file of that name already in the trash
        model_building_utils.navigate_to_folder(client, "Models");
        model_building_utils.delete_file(client, 'Test2.model', "/Models/");
        model_building_utils.close_file_dialog(client);
    },

    'Rename, move and delete folders': function (client) {
        const { open_file_dialog, close_file_dialog, navigate_to_folder, move_file,
            folder_action, expect_file, expect_no_file } = model_building_utils;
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
