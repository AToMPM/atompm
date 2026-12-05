/*
 * This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
 * Copyright 2011 by the AToMPM team and licensed under the LGPL
 * See COPYING.lesser and README.md in the root of this project for full details
 */

async function user_exists(client, username, password) {
    await client.execute(
        function (username, password) {
            UserManagement.validateCredentials(username, password);
        }, [username, password]);

    let user_exists = false;
    await client.getText('div[id=div_login_error]', function (result) {
        user_exists = !result.value.includes('login failed');
    });
    return user_exists;
}

async function create_user(client, username, password) {
    await client.execute(
        function (username, password) {
            UserManagement.signup(username, password);
        }, [username, password]);
}

async function login(client, username, pass) {

    //set default value
    username = username ? username : 'testuser';
    pass = pass ? pass : 'test';

    client.updateValue("#input_username", username);
    client.updateValue("#input_password", pass);
    client.click("#login_button");

    client.pause(500);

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
    user_exists,
    create_user,
    login,
    ensure_logged_in,
};