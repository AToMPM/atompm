/*
 * This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
 * Copyright 2011 by the AToMPM team and licensed under the LGPL
 * See COPYING.lesser and README.md in the root of this project for full details
 */

// Runs a small transformation for each type of rule. All of them color nodes
// of the same model, a tree of 11 nodes.

const user_utils = require('./user_utils');
const model_utils = require('./model_utils');
const mouse_tracking = require('./mouse_tracking.js');

const folder = "Formalisms/LCA-new";
const play_button = "#\\2f Toolbars\\2f TransformationController\\2f TransformationController\\2e buttons\\2e model\\2f play";
const nodes = '[id*="LCA.defaultIcons/NodeIcon/"][id$=".instance"]';
const links = '[id*="LCA.defaultIcons/"][id*="Link/"][id$=".instance"]';

const RED = "rgb(255, 0, 0)";
const YELLOW = "rgb(255, 255, 0)";
const GREEN = "rgb(0, 128, 0)";

const TIMEOUT = 10000;

function run_transformation(client, subfolder, name) {
    model_utils.load_model(client, folder + "/samples", "acmse.model");
    client.expect.elements(nodes).count.to.equal(11).before(TIMEOUT);
    client.expect.elements(links).count.to.equal(10).before(TIMEOUT);
    check_colored(client, [RED, YELLOW, GREEN], names => names.length === 0, "No node is colored yet");

    model_utils.load_transformation(client, folder + "/" + subfolder, name);
    client.click(play_button);
}

// Wait until the names of the nodes with one of these colors are as expected.
function check_colored(client, colors, expected, message) {
    let names = [];
    client.waitUntil(async function () {
        // the value is only in the callback, see canvas_utils.move_element
        names = await new Promise(resolve =>
            client.execute(function (nodes, colors) {
                return Array.from(document.querySelectorAll(nodes))
                    .filter(node => colors.includes(getComputedStyle(node.querySelector('circle, ellipse, path')).fill))
                    .map(node => node.textContent.trim());
            }, [nodes, colors], response => resolve(response.value)));
        return Array.isArray(names) && expected(names);
    }, TIMEOUT, 100, message)
        .perform(function () {
            client.assert.ok(true, message + ": " + names.sort().join(", "));
        });
}

// These rules stop after 5 iterations: check that no 6th node follows.
function check_five_colored(client, colors) {
    const five = names => names.length === 5;
    check_colored(client, colors, five, "5 nodes are colored");
    client.pause(1000);
    check_colored(client, colors, five, "Still 5 nodes are colored");
}

module.exports = {

    beforeEach: async function (client) {
        await user_utils.open_atompm(client);
        await user_utils.ensure_logged_in(client);
        mouse_tracking.track_mouse(client);
    },

    'Login': async function (client) {
        await user_utils.login(client);
    },

    // Colors the lowest common ancestor of the input nodes, D and J. It adds
    // temporary links, which the CRule removes at the end.
    'FRule, SRule, ARule and CRule': function (client) {
        run_transformation(client, "naive", "T_naive.model");
        check_colored(client, [RED], names => names.join() === "A", "Only the common ancestor is red");
        client.expect.elements(links).count.to.equal(10).before(TIMEOUT);
    },

    'LQSRule, with a QRule and a CRule': function (client) {
        run_transformation(client, "lqsrule", "T_lqsrule_withCRule.model");
        check_colored(client, [RED], names => names.length === 11, "All nodes are red");
    },

    'LRule, with a QRule': function (client) {
        run_transformation(client, "lrule", "T_lrule.model");
        check_colored(client, [RED], names => names.length === 11, "All nodes are red");
    },

    'LFRule': function (client) {
        run_transformation(client, "lfrule", "T_lfrule.model");
        check_colored(client, [YELLOW], names => names.length === 11, "All nodes are yellow");
    },

    'LSRule': function (client) {
        run_transformation(client, "lsrule", "T_lsrule.model");
        check_five_colored(client, [RED]);
    },

    // picks one of its three rules at random each time
    'BSRule': function (client) {
        run_transformation(client, "bsrule", "T_bsrule.model");
        check_five_colored(client, [RED, YELLOW, GREEN]);
    },

};
