/*
 * This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
 * Copyright 2011 by the AToMPM team and licensed under the LGPL
 * See COPYING.lesser and README.md in the root of this project for full details
 */

// Autosave must never replace a model on disk with a different one.

const fs = require('fs');
const net = require('net');
const user_utils = require('./user_utils');
const model_utils = require('./model_utils');
const canvas_utils = require('./canvas_utils');
const div_utils = require('./div_utils');
const file_dialog_utils = require('./file_dialog_utils');
const { wait_for_toolbar_button } = require('./page_utils');

// run_tests.sh makes a fresh copy of this folder for each run
const user_folder = './users/testuser/';
const model = '/__Examples__/Models/traffic.model';
const backup_file = user_folder + '__Examples__/Models/.autosave.traffic.model';

const AUTOSAVE_SECONDS = 1;

// The browser reaches the server through this relay, so that a test can cut the
// connection. Chrome's own offline mode leaves open sockets connected.
const relay = {
    sockets: new Set(),
    connected: true,

    start(server_url, done) {
        this.server = net.createServer(browser => {
            if (!this.connected) {
                browser.destroy();
                return;
            }
            const server = net.connect(server_url.port, server_url.hostname);
            for (const [socket, other] of [[browser, server], [server, browser]]) {
                this.sockets.add(socket);
                socket.on('error', () => {});
                socket.on('close', () => {
                    this.sockets.delete(socket);
                    other.destroy();
                });
                socket.pipe(other);
            }
        });
        this.server.listen(0, () => done(this.server.address().port));
    },

    cut() {
        this.connected = false;
        this.sockets.forEach(socket => socket.destroy());
    },

    restore() {
        this.connected = true;
    },

    stop() {
        this.cut();
        this.server.close();
    }
};

function count_nodes(file) {
    // a save may be halfway through writing the file
    try {
        return Object.keys(JSON.parse(fs.readFileSync(file, 'utf8')).asm.nodes).length;
    } catch (e) {
        return undefined;
    }
}

// Takes effect when the page is loaded.
function set_autosave_mode(mode) {
    const prefs = JSON.parse(fs.readFileSync(user_folder + 'prefs', 'utf8'));
    prefs['autosave-delay'].value = AUTOSAVE_SECONDS;
    prefs['autosave-mode'].value = mode;
    fs.writeFileSync(user_folder + 'prefs', JSON.stringify(prefs, null, '\t'));
}

// Make a change, so that autosave has something to save.
function insert_model(client) {
    client.execute(name => _insertModel(name), [model])
        .assert.titleContains('+ traffic');
}

// Make a change to an unnamed model.
function draw_class(client) {
    const formalism = '/Formalisms/__LanguageSyntax__/SimpleClassDiagram/SimpleClassDiagram.umlIcons.metamodel';
    const class_icon = '[id="' + formalism + '/ClassIcon"]';

    model_utils.load_toolbar(client, [formalism]);
    client.waitForElementPresent(class_icon, 2000, "Class button shown")
        .click(class_icon);
    canvas_utils.create_class(client, 100, 200, 0);
}

// Write a model, and a newer backup of it without any elements.
function write_model_and_backup(name) {
    const file = user_folder + name + '.model';
    const backup = JSON.parse(fs.readFileSync(user_folder + model, 'utf8'));
    fs.writeFileSync(file, JSON.stringify(backup));
    const minute_ago = Date.now() / 1000 - 60;
    fs.utimesSync(file, minute_ago, minute_ago);

    for (const half of [backup.asm, backup.csm]) {
        half.nodes = {};
        half.edges = [];
    }
    fs.writeFileSync(user_folder + '.autosave.' + name + '.model', JSON.stringify(backup));
}

function press(client, key) {
    client.perform(function () {
        return this.actions({ async: false }).sendKeys(key);
    });
}

module.exports = {

    before: function (client, done) {
        set_autosave_mode('backup');

        const url = new URL(client.launch_url);
        relay.start(new URL(client.launch_url), port => {
            url.port = port;
            client.launch_url = url.href;
            done();
        });
    },

    beforeEach: async function (client) {
        await user_utils.open_atompm(client);
        await user_utils.ensure_logged_in(client);
    },

    'Login': async function (client) {
        await user_utils.login(client);
    },

    'Lost connection keeps the backup': function (client) {
        let nodes, dialogs;

        // older than the model, as autosave would also wait while a newer one is offered
        client.perform(() => {
            fs.writeFileSync(backup_file, 'older backup');
            fs.utimesSync(backup_file, 0, 0);
        });
        model_utils.load_multiple_models(client, [model]);
        client.pause(2500 * AUTOSAVE_SECONDS)
            .perform(() => {
                client.assert.strictEqual(fs.readFileSync(backup_file, 'utf8'), 'older backup',
                    "Opening a model leaves its backup alone");
            });

        insert_model(client);
        client.waitUntil(() => {
            nodes = count_nodes(backup_file);
            return nodes > 0;
        }, 10000, 100, "Autosave writes a backup");

        client.perform(() => relay.cut());
        client.waitForElementVisible('#div_dialog_0', 10000, "Error dialog opens")
            .assert.textContains('#div_dialog_0', 'lost connection to back-end');
        client.perform(() => relay.restore());
        client.execute(() => __dialog_stack.length, [], result => {
            dialogs = result.value;
        });

        // time for the page to reconnect, if it tries, and to autosave
        client.pause(6000 + 2 * AUTOSAVE_SECONDS * 1000)
            .perform(() => {
                client.assert.strictEqual(count_nodes(backup_file), nodes,
                    "Backup still has all " + nodes + " elements");
            });
        client.execute(() => __dialog_stack.length, [], result => {
            client.assert.strictEqual(result.value, dialogs, "Autosave opens no more dialogs");
        });

        // the user manual suggests this call for when the save button can't be used
        client.execute(() => _saveModel());
        client.expect.element('body').text.to.contain('not saved: lost connection to back-end').before(2000);

        // Esc closes that error, but nothing closes the one below it
        press(client, client.Keys.ESCAPE);
        client.waitForElementNotPresent('#dialog_btn', 2000, "Esc closes the save error");
        for (const key of ['ESCAPE', 'ENTER']) {
            press(client, client.Keys[key]);
            client.pause(200)
                .assert.visible('#div_dialog_0', key + " leaves the lost connection dialog open");
        }
        client.assert.textContains('#div_dialog_0', 'reload the page');

        // the next tests load this model without being offered the backup
        client.perform(() => fs.rmSync(backup_file));
    },

    'Failed load leaves the file alone': async function (client) {
        const broken_model = '/missing_metamodel.model';
        const broken_file = user_folder + broken_model;
        const broken_text = fs.readFileSync(user_folder + model, 'utf8')
            .replaceAll('/__Examples__/Formalisms/', '/__Examples__/Missing/');
        fs.writeFileSync(broken_file, broken_text);

        set_autosave_mode('overwrite');
        await user_utils.open_atompm(client);
        model_utils.load_multiple_models(client, [model]);
        insert_model(client);

        client.execute(name => _loadModel(name), [broken_model])
            .waitForElementVisible('#dialog_btn', 5000, "Load fails with an error")
            .assert.textContains('#div_dialog_0', 'File not found')
            .click('#dialog_btn')
            .pause(3 * AUTOSAVE_SECONDS * 1000)
            .perform(() => {
                client.assert.ok(fs.readFileSync(broken_file, 'utf8') === broken_text,
                    "Autosave didn't change the file that failed to load");
            })
            .assert.titleContains(model);

        // a save during a load could write the new model into the old file
        client.execute(name => {
            _loadModel(name);
            _saveModel();
        }, [model]);
        client.expect.element('body').text.to.contain('not saved: a model is still loading').before(2000);
    },

    'Unnamed model stays unnamed': async function (client) {
        const save_button = '[id="/Toolbars/MainMenu/MainMenu.buttons.model/saveModel"]';
        const list_backups = () => fs.readdirSync(user_folder)
            .filter(name => name.startsWith('.autosave-unnamed.') && name.endsWith('.model'));

        // the backup of another window
        const other_backup = user_folder + '.autosave-unnamed.other.model';
        fs.writeFileSync(other_backup, 'other backup');
        const old_backups = list_backups();
        const new_backups = () => list_backups().filter(name => !old_backups.includes(name));
        let backup;

        set_autosave_mode('overwrite');
        await user_utils.open_atompm(client);
        draw_class(client);

        client.waitUntil(() => count_nodes(user_folder + new_backups()[0]) === 1, 10000, 100,
            "Autosave writes a backup of the unnamed model");
        client.pause(500)
            .assert.titleContains('+ [Unnamed]');

        wait_for_toolbar_button(client, save_button, "save");
        client.click(save_button)
            .waitForElementVisible('#new_file', 5000, "Save asks for a file name");

        // the same after opening its backup
        await client.perform(() => {
            backup = new_backups()[0];
        });
        await user_utils.open_atompm(client);
        file_dialog_utils.open_file_dialog(client, '~');
        file_dialog_utils.expect_no_file(client, backup);
        client.click('#show_backups');
        file_dialog_utils.expect_file(client, backup);
        client.click('#' + div_utils.fix_selector(backup))
            .saveScreenshot('screenshots/140_autosave_test/show_backups.png')
            .click('#dialog_btn')
            .waitForElementPresent(div_utils.get_class_div(0), 5000, "Backup loaded")
            .pause(500)
            .assert.titleContains('+ [Unnamed]');
        wait_for_toolbar_button(client, save_button, "save");
        client.click(save_button)
            .waitForElementVisible('#new_file', 5000, "Save asks for a file name");

        // autosave keeps using the opened backup, until the model has a name
        client.pause(3 * AUTOSAVE_SECONDS * 1000)
            .perform(() => client.assert.deepStrictEqual(new_backups(), [backup],
                "The model still has one backup"))
            .execute(name => _saveModel(name), ['/named.model']);
        client.waitUntil(() => new_backups().length === 0, 5000, 100,
            "Saving the model removes its backup");
        client.perform(() => {
            client.assert.equal(count_nodes(user_folder + 'named.model'), 1, "Model saved");
            client.assert.ok(fs.existsSync(user_folder + '_Trash_/' + backup), "Backup is in the trash");
            client.assert.equal(fs.readFileSync(other_backup, 'utf8'), 'other backup',
                "The other backup is unchanged");
        });
    },

    'Opened backup is unsaved work': async function (client) {
        const name = '/restored.model';
        const file = user_folder + name;
        const nodes = count_nodes(user_folder + model);
        write_model_and_backup('restored');
        const text = fs.readFileSync(file, 'utf8');

        set_autosave_mode('overwrite');
        await user_utils.open_atompm(client);
        client.execute(name => _loadModel(name), ['/.autosave.restored.model']);
        client.expect.title().to.contain('+ restored').before(5000);
        client.pause(3 * AUTOSAVE_SECONDS * 1000)
            .assert.titleContains('+ restored')
            .perform(() => client.assert.ok(fs.readFileSync(file, 'utf8') === text,
                "Autosave didn't change the model"));

        client.execute(() => _saveModel());
        client.waitUntil(() => count_nodes(file) === 0, 5000, 100, "Save writes the model");

        // from now on, autosave overwrites the model again
        client.execute(name => _insertModel(name), [model]);
        client.waitUntil(() => count_nodes(file) === nodes, 10000, 100, "Autosave writes the model");
    },

    'Newer backup is offered': async function (client) {
        const name = '/offered.model';
        const file = user_folder + name;
        const backup = user_folder + '.autosave.offered.model';
        const trashed = user_folder + '_Trash_/.autosave.offered.model';
        const nodes = count_nodes(user_folder + model);
        const open_button = '#open_backup';
        const keep_button = '#keep_version';

        write_model_and_backup('offered');
        set_autosave_mode('backup');
        await user_utils.open_atompm(client);

        client.execute(name => _loadModel(name), [name]);
        client.waitForElementVisible(open_button, 5000, "Backup is offered");
        // an unsaved change, as another user can make
        client.execute(name => _insertModel(name), [model]);
        client.expect.title().to.contain('+ offered').before(5000);
        press(client, client.Keys.ESCAPE);
        client.pause(3 * AUTOSAVE_SECONDS * 1000)
            .assert.visible(open_button, "Escape doesn't answer")
            .perform(() => client.assert.equal(count_nodes(backup), 0,
                "Autosave waits for the answer"));

        client.click(open_button)
            .waitForElementNotPresent(open_button, 2000, "Dialog closes");
        client.waitUntil(async () => !await client.execute(() => __loading), 5000, 100, "Backup is loaded");
        client.assert.titleContains('+ offered')
            .perform(() => client.assert.equal(count_nodes(file), nodes, "Model is unchanged"));
        client.execute(() => _saveModel());
        client.waitUntil(() => count_nodes(file) === 0, 5000, 100, "Backup was opened");

        client.execute(name => _loadModel(name), [name]);
        client.waitUntil(async () => !await client.execute(() => __loading), 5000, 100, "Model is loaded");
        client.assert.not.elementPresent(open_button, "Older backup is not offered");

        client.perform(() => write_model_and_backup('offered'));
        client.execute(name => _loadModel(name), [name]);
        client.waitForElementVisible(keep_button, 5000, "Backup is offered")
            .click(keep_button)
            .waitForElementNotPresent(keep_button, 2000, "Dialog closes");
        client.waitUntil(() => count_nodes(trashed) === 0 && !fs.existsSync(backup), 5000, 100,
            "Backup is moved to the trash");
        client.assert.not.titleContains('+')
            .perform(() => client.assert.equal(count_nodes(file), nodes, "Model is kept"));
    },

    'Undoing a load restores the file name': async function (client) {
        const undo_button = '[id="/Toolbars/MainMenu/MainMenu.buttons.model/undo"]';
        const redo_button = '[id="/Toolbars/MainMenu/MainMenu.buttons.model/redo"]';
        const second_model = '/second.model';
        fs.copyFileSync(user_folder + model, user_folder + second_model);

        set_autosave_mode('backup');
        await user_utils.open_atompm(client);
        model_utils.load_multiple_models(client, [model, second_model]);
        wait_for_toolbar_button(client, undo_button, "undo");

        client.click(undo_button);
        client.expect.title().to.contain(model).before(5000);
        client.click(redo_button);
        client.expect.title().to.contain(second_model).before(5000);
        client.click(undo_button);
        client.expect.title().to.contain(model).before(5000);
        client.click(undo_button);
        client.expect.title().to.contain('+ [Unnamed]').before(5000);
    },

    'Failed save stays unsaved': async function (client) {
        // the server can't write to a name that is a folder
        const folder = '/folder.model';
        fs.mkdirSync(user_folder + folder);

        set_autosave_mode('backup');
        await user_utils.open_atompm(client);
        draw_class(client);

        client.execute(name => _saveModel(name), [folder])
            .waitForElementVisible('#dialog_btn', 5000, "Save fails with an error")
            .assert.textContains('#div_dialog_0', 'not saved')
            .assert.titleContains('+ [Unnamed]');
    },

    after: function (client) {
        client.end(() => relay.stop());
    },
};
