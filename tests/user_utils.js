/*
 * This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
 * Copyright 2011 by the AToMPM team and licensed under the LGPL
 * See COPYING.lesser and README.md in the root of this project for full details
 */

// Wait until the server has answered a login or sign-up attempt: either the
// login screen is gone (success) or the given error box shows a message.
// Returns the error text ('' on success).
async function wait_for_login_reply(client, error_div, timeout) {
    let error_text = '';
    await client.waitUntil(async function () {
        error_text = await client.getText(error_div);
        const login_visible = await client.isVisible('#div_login');
        return error_text !== '' || login_visible === false;
    }, timeout, 100, 'Server answered (' + error_div + ')');
    return error_text;
}

// Wait until the page is ready to use: either the login screen is shown, or
// the main menu and the toolbars that a new user's preferences load
// ('autoloaded-toolbars' in users/(default)/prefs). The toolbars load once the
// server has set up the session; requests sent before that fail.
async function wait_until_ready(client) {
    const toolbars = ['MainMenu/MainMenu', 'CompileMenu/CompileMenu',
        'TransformationController/TransformationController',
        'TransformationEditor/TransformationEditor'
    ].map(name => '/Toolbars/' + name + '.buttons.model')
        .concat('/Formalisms/Workflows/Workflow.buttons.model');

    await client.waitUntil(async function () {
        return await client.execute(function (toolbars) {
            const login = document.getElementById('div_login');
            return (!!login && getComputedStyle(login).display !== 'none')
                || toolbars.every(id => document.getElementById('div_toolbar_' + id));
        }, [toolbars]);
    }, 10000, 20, 'AToMPM page not ready');
}

async function open_atompm(client) {
    await client.url(client.launch_url);
    await wait_until_ready(client);
}

// Try to log in through the login form. If the user exists with this
// password, this logs them in. Returns false only if the server reports
// that the user doesn't exist.
async function user_exists(client, username, password) {
    await client.waitForElementVisible('#div_login', 10000, 'Login screen shown');
    await client.updateValue('#input_username', username);
    await client.updateValue('#input_password', password);
    await client.click('#login_button');

    const error_text = await wait_for_login_reply(client, '#div_login_error', 10000);
    return !error_text.includes('login failed');
}

// Sign up through the "create one now" form and wait until the server has
// finished creating the user (it copies users/(default)/ and then writes
// passwd before answering), which also logs the new user in.
async function create_user(client, username, password) {
    await client.click({selector: 'create one now', locateStrategy: 'link text'});
    await client.waitForElementVisible('#form_signup', 2000, 'Sign-up form shown');
    await client.updateValue('#new_username', username);
    await client.updateValue('#new_password', password);
    await client.updateValue('#new_password2', password);
    await client.click('#form_signup a.enabled_link');

    const error_text = await wait_for_login_reply(client, '#div_signup_error', 30000);
    client.assert.strictEqual(error_text, '', 'Sign-up succeeded');
    await client.waitForElementNotVisible('#div_login', 1000, 'Login screen hidden after sign-up');
}

async function login(client, username, pass) {

    //set default value
    username = username ? username : 'testuser';
    pass = pass ? pass : 'test';

    await client.waitForElementVisible('#div_login', 10000, "Login screen shown (fresh browser?)");
    await client.updateValue("#input_username", username);
    await client.updateValue("#input_password", pass);
    await client.click("#login_button");

    const error_text = await wait_for_login_reply(client, '#div_login_error', 10000);
    client.assert.strictEqual(error_text, '', "Login accepted");
    await wait_until_ready(client);

    client.getTitle(function (title) {
        this.assert.ok(title.includes("AToMPM - [Unnamed]"), "AToMPM is opened - '" + title + "'");
    });
}

// Log in through the login form, but only if the page is showing it.
// Lets a single testcase run on its own (run_tests.sh --testcase "..."),
// since that skips the suite's 'Login' testcase. No-op once logged in.
async function ensure_logged_in(client, username, pass) {
    // leave the suite's own 'Login' testcase to do (and assert) the login
    if (client.currentTest && client.currentTest.name === 'Login') {
        return;
    }
    const login_visible = await client.isVisible({
        selector: '#div_login',
        suppressNotFoundErrors: true,
        timeout: 0
    });
    if (login_visible === true) {
        await login(client, username, pass);
    }
}

module.exports = {
    '@disabled': true,
    open_atompm,
    user_exists,
    create_user,
    login,
    ensure_logged_in,
};