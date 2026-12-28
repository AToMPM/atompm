// Drawing and editing on the canvas.

const assert = require('node:assert/strict');
const div_utils = require('./div_utils');

// Length of each mouse move in ms; WebDriver's default is 100.
const MOVE_MS = 20;

function find(client, selector, found) {
    // Report a missing element here, before a later action tries to use it.
    return client.findElement({ selector, suppressNotFoundErrors: true, abortOnFailure: true }, response => {
        const element = response?.value;
        assert.ok(typeof element?.getId === 'function' && element.getId(),
            "Canvas element not found: " + selector);
        found(element);
    });
}

function create_class(client, x, y, i, element_type) {

    let class_div;
    if (element_type == undefined) {
        class_div = div_utils.get_class_div(i);
    } else if (element_type.includes("defaultIcons")) {
        class_div = div_utils.build_div(element_type, i);
    } else {
        class_div = div_utils.get_element_div(element_type, i);
    }

    client.perform(function () {
        const actions = this.actions({ async: false });
        return actions
            .move({ 'origin': 'viewport', 'x': x, 'y': y, 'duration': MOVE_MS })
            .press(2)
            .pause(20)
            .release(2);
    });

    client.waitForElementPresent(class_div, 10000, "Created class: " + class_div);

    return class_div;

}

function create_classes(client, x_coords, y_coords, curr_num_elements, element_type) {
    for (let x of x_coords) {
        for (let y of y_coords) {
            create_class(client, x, y, curr_num_elements, element_type);
            curr_num_elements++;
        }
    }

    return curr_num_elements;
}

function create_assoc(client, start_div, end_div, relation_div, offset, offset2) {

    ensure_nothing_selected(client, "create_assoc");

    if (offset2 == undefined) {
        offset2 = offset;
    }

    let start, end;
    // every node and link icon has an id ending in .instance; a new link
    // adds exactly one, so its appearance shows the server's reply was drawn
    const icon_ids = () => Array.from(document.querySelectorAll('[id$=".instance"]'), e => e.id);
    let ids_before = [];

    client.execute(icon_ids, [], response => {
        ids_before = response.value;
    });
    find(client, start_div, element => { start = element; });
    find(client, end_div, element => { end = element; })
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .move({ 'origin': start, "x": offset[0], "y": offset[1], 'duration': MOVE_MS })
                .press(2)
                .move({ 'origin': end, "x": offset2[0], "y": offset2[1], 'duration': MOVE_MS })
                .release(2)
        })


        // move_to_element_ratio(client, start_div, 50 + offset, 50 + offset);
        // client.mouseButtonDown('right');
        // move_to_element_ratio(client, end_div, 50 + offset, 50 + offset);
        // client.mouseButtonUp('right').pause(300);

        .perform(function () {
            if (relation_div != undefined && relation_div != "") {
                client.waitForElementPresent(relation_div, 2000, "Relation option present: " + relation_div)
                    .click(relation_div)
                    .waitForElementPresent("#dialog_btn", 3000, "Assoc menu opens")
                    .click("#dialog_btn")
                    .waitForElementNotPresent("#dialog_btn", 3000, "Assoc menu closes");
            }
        });

    let new_ids = [];
    client.waitUntil(async function () {
        const ids = await new Promise(resolve =>
            client.execute(icon_ids, [], response => resolve(response.value)));
        new_ids = Array.isArray(ids) ? ids.filter(id => !ids_before.includes(id)) : [];
        return new_ids.length > 0;
    }, 3000, 100, "Link not created: " + start_div + " -> " + end_div)
        .perform(function () {
            console.log("create_assoc: new " + JSON.stringify(new_ids)
                + ", from " + start_div + " to " + end_div);
            client.assert.ok(new_ids.length == 1, "Link created: " + new_ids.join(", "));
        });

    deselect_all(client);
}

function move_element(client, from_div, to_div, from_offset, to_offset) {

    ensure_nothing_selected(client, "move_element");

    let start, end;
    find(client, from_div, element => { start = element; });
    find(client, to_div, element => { end = element; });

    // remember where the element is, to check below that the drag moved it
    let before;
    client.getLocation(from_div, response => {
        before = response.value;
    })
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .move({ "origin": start, "x": from_offset[0], "y": from_offset[1], 'duration': MOVE_MS })
                .click(0)
                .pause(20)
                .press(0)
                .pause(20)
                .move({ "origin": end, "x": to_offset[0], "y": to_offset[1], 'duration': MOVE_MS })
                .pause(20)
                .release(0)

            //dragAndDrop(start, end);
        });

    // fail here, not steps later, if the drag silently did nothing
    // (e.g. it grabbed something else, or the element was being redrawn)
    // (in these queued-style tests, `await client.getLocation()` inside
    // waitUntil gives the command chain, not the value: use the callback)
    client.waitUntil(async function () {
        const now = await new Promise(resolve =>
            client.getLocation(from_div, response => resolve(response.value)));
        return now !== undefined && now !== null &&
            (Math.abs(now.x - before.x) > 5 || Math.abs(now.y - before.y) > 5);
    }, 5000, 100, "Element did not move: " + from_div + " -> " + to_div);
    client.assert.ok(true, "Moved element: " + from_div + " -> " + to_div);

    deselect_all(client);
}

function set_attribs(client, num, attrs, element_type, div_suffix, offset) {

    let element_div = element_type;
    if (element_type == undefined) {
        element_div = div_utils.get_class_div(num);
    } else if (!element_type.includes("instance")) {
        element_div = div_utils.build_div(element_type, num);
    }

    if (div_suffix != undefined) {
        element_div += div_suffix;
    }

    if (offset == undefined) {
        offset = [0, 0];
    }

    ensure_nothing_selected(client, "set_attribs");
    let ele;

    client.waitForElementPresent(element_div, 2000, "Find element for attrib set: " + element_div);
    find(client, element_div, element => { ele = element; })
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .move({ 'origin': ele, "x": offset[0], "y": offset[1], 'duration': MOVE_MS })
                .click();
        })
        // logged after the click, so the lookup doesn't delay it; compare
        // with the mousedown target in logs/<test>_browser.log
        .getElementRect(element_div, rect => {
            console.log("set_attribs clicked " + element_div + " at offset "
                + JSON.stringify(offset) + ", rect " + JSON.stringify(rect.value));
        })
        // Insert only opens the editor when something is selected
        .waitForElementPresent('rect.canvas_selection', 2000, "Element selected: " + element_div)
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions.sendKeys(client.Keys.INSERT);
        })
        .waitForElementPresent("#dialog_btn", 5000, "Editing menu opens")
        .perform((function (attrs) {
            let ele2;
            for (const [key, value] of Object.entries(attrs)) {
                find(client, key, element => { ele2 = element; })
                    .perform(function () {
                        if (key.includes("checkbox") || key.includes("choice_") || key.includes("boolean")) {
                            client.moveToElement(ele2, offset[0], offset[1])
                                .click(ele2);
                        } else
                            client.updateValue(key, value);
                    })
            }
        }).call(this, attrs))
        .click("#dialog_btn")
        .waitForElementNotPresent("#dialog_btn", 3000, "Editing menu closes")

    // wait until the server's change has come back and been drawn, so the
    // next action does not race it: fields shown as text on the element
    // (name, typename, textContent) must show their new value
    for (const [key, value] of Object.entries(attrs)) {
        if (/#tr_(name|typename|textContent) /.test(key) && typeof value === 'string' && value !== '') {
            client.expect.element(element_div).text.to.contain(value);
        }
    }

    deselect_all(client);
}

function move_to_element_ratio(client, element, x_ratio, y_ratio) {

    client.getElementSize(element, function (result) {
        let x_pos = Math.trunc(x_ratio / 100 * result.value.width);
        let y_pos = Math.trunc(y_ratio / 100 * result.value.height);
        //console.log("X: " + x_pos + " Y: " + y_pos);
        client.moveToElement(element, x_pos, y_pos);
    });
}

function delete_element(client, element) {
    ensure_nothing_selected(client, "delete_element");

    let ele;
    find(client, element, found => { ele = found; })
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .move({ 'origin': ele, 'duration': MOVE_MS })
                .click()
        })
        .pause(200)
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .sendKeys(client.Keys.DELETE);
        })
        .waitForElementNotPresent(element, 2000, "Deleted element");

    deselect_all(client);
}

function hit_control_element(client, element) {
    //deselect_all(client);

    let ele;
    find(client, element, found => { ele = found; })
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .move({ 'origin': ele, 'duration': MOVE_MS })
                .click()
        })
        .pause(200)
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .sendKeys(client.Keys.CONTROL);
        });

    //client.waitForElementNotPresent(element, 2000, "Deleted element");

    //deselect_all(client);
}

function scroll_geometry_element(client, element, scrollAmount, scrollTimes) {
    client.waitForElementPresent(element, 2000, element + " present");
    move_to_element_ratio(client, element, 50, 50);
    client.execute(function (btn_div, scrollAmount, scrollTimes) {
        let element = $(btn_div);
        for (let i = 0; i < scrollTimes; i++) {
            element.get(0).onwheel(scrollAmount);
        }
    }, [element, scrollAmount, scrollTimes]);
}

// Select everything in an area, by dragging a box around it from an empty spot.
function select_area(client, x1, y1, x2, y2) {
    ensure_nothing_selected(client, "select_area");
    client.perform(function () {
        const actions = this.actions({ async: false });
        return actions
            .move({ 'origin': 'viewport', 'x': x1, 'y': y1, 'duration': MOVE_MS })
            .press(0)
            .pause(20)
            .move({ 'origin': 'viewport', 'x': x2, 'y': y2, 'duration': MOVE_MS })
            .pause(20)
            .release(0);
    })
        .waitForElementPresent('rect.canvas_selection', 2000, "Area selected");
}

function deselect_all(client) {
    // Esc twice: the first one may only close a menu or leave a mode
    client
        .perform(function () {
            const actions = this.actions({ async: false });
            return actions
                .sendKeys(client.Keys.ESCAPE)
                .sendKeys(client.Keys.ESCAPE)
        });
    // a selection is drawn as rect.canvas_selection; wait until it is gone
    client.waitForElementNotPresent('rect.canvas_selection', 2000, "Nothing selected");
}

// Helpers end with deselect_all, so usually nothing is selected when the
// next one starts: then skip the Esc presses. Otherwise log it and deselect.
function ensure_nothing_selected(client, helper) {
    client.elements('css selector', 'rect.canvas_selection', function (result) {
        if (result.value && result.value.length > 0) {
            console.log(helper + ": selection left over, deselecting");
            deselect_all(client);
        }
    });
}

module.exports = {
    create_class,
    create_classes,
    create_assoc,
    move_element,
    set_attribs,
    move_to_element_ratio,
    delete_element,
    hit_control_element,
    scroll_geometry_element,
    select_area,
    deselect_all,
};
