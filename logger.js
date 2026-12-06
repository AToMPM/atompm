/* This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
*  Copyright 2011 by the AToMPM team and licensed under the LGPL
*  See COPYING.lesser and README.md in the root of this project for full details
*/


/**
 * A simple logger, somewhat copied from the API of Winston
 * https://github.com/winstonjs/winston#logging-levels
 * Future work could be to import Winston directly
 */

let curr_log_level = 3;

const LOG_LEVELS = {
    ERROR: 0,
    WARN: 1,
    INFO: 2,
    HTTP: 3,
    VERBOSE: 4,
    DEBUG: 5,
    SILLY: 6
}

function return_level_names() {
    let ret = [];
    for (const enumMember in LOG_LEVELS) {
        ret.push(enumMember);
    }
    return ret;
}

function set_level(new_level) {
    curr_log_level = new_level
}

function get_level() {
    return curr_log_level;
}

function log(log_level, msg) {
    if (log_level.toUpperCase() === "ERROR") {
        error(msg);
    } else if (log_level.toUpperCase() === "WARN") {
        warn(msg);
    } else if (log_level.toUpperCase() === "INFO") {
        info(msg);
    } else if (log_level.toUpperCase() === "HTTP") {
        http(msg);
    } else if (log_level.toUpperCase() === "VERBOSE") {
        verbose(msg);
    } else if (log_level.toUpperCase() === "DEBUG") {
        debug(msg);
    } else if (log_level.toUpperCase() === "SILLY") {
        silly(msg);
    }
}

function _get_stack_loc() {
    const e = new Error();
    const stack = e.stack.split("\n");
    let loc = stack[4].split("/")
    loc = loc[loc.length - 1].split(":")
    return loc[0] + "(" + loc[1].padStart(4, ' ') + ")"
}

// local wall-clock time, HH:MM:SS.mmm, to line log entries up with test steps
function _get_time() {
    const d = new Date();
    const pad = (n, w) => String(n).padStart(w, '0');
    return pad(d.getHours(), 2) + ":" + pad(d.getMinutes(), 2) + ":" +
        pad(d.getSeconds(), 2) + "." + pad(d.getMilliseconds(), 3);
}

// NOTE: _get_stack_loc() must be called directly from these two functions
// (it reads a fixed stack depth to find the logging call's location)
function _get_postfix() {
    return _get_time() + " " + _get_stack_loc()
}

function _get_prefix() {
    return "\%\%\%\%" + _get_time() + " " + _get_stack_loc() + "::"
}

function error(msg) {
    if (curr_log_level < LOG_LEVELS.ERROR) {
        return
    }
    console.error(_get_prefix() + msg);
}

function warn(msg) {
    if (curr_log_level < LOG_LEVELS.WARN) {
        return
    }
    console.warn(_get_prefix() + msg);
}

function info(msg) {
    if (curr_log_level < LOG_LEVELS.INFO) {
        return
    }
    console.log(msg);
}

function http(msg) {
    if (curr_log_level < LOG_LEVELS.HTTP) {
        return
    }
    if (arguments.length === 1) {
        console.log(_get_prefix() + "%c" + msg, 'color: #006400');
    }
    else{
        if (arguments[1].from !== undefined && arguments[1].to !== undefined) {
            let messageType = "  ->>  ";
            if(arguments[1].type !== undefined) {
                messageType = "  " + arguments[1].type + "  ";
            }
            console.log( arguments[1].from + messageType + arguments[1].to + " : " + msg + " <br/> " + _get_postfix());
        } else if (arguments[1].at !== undefined) {
            console.log("Note right of " + arguments[1].at + " : " + msg + " <br/> " + _get_postfix());
        }
    }

}

function verbose(msg) {
    if (curr_log_level < LOG_LEVELS.VERBOSE) {
        return
    }
    console.log(_get_prefix() + "%c" + msg, 'color: #00008B');
}

function debug(msg) {
    if (curr_log_level < LOG_LEVELS.DEBUG) {
        return
    }
    console.log(_get_prefix() + "%c" + msg, 'color: #808080');
}

function silly(msg) {
    if (curr_log_level < LOG_LEVELS.SILLY) {
        return
    }
    console.log(_get_prefix() + "%c" + msg, 'color: #C71585');
}

module.exports = {
    LOG_LEVELS,
    return_level_names,
    set_level,
    get_level,
    log,
    error,
    warn,
    info,
    http,
    verbose,
    debug,
    silly
}
