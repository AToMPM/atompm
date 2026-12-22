/* This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
*  Copyright 2011 by the AToMPM team and licensed under the LGPL
*  See COPYING.lesser and README.md in the root of this project for full details
*/

const _cp = require("child_process");
const _path = require("path");
const logger = require("./logger");

const PYTHON = process.platform === "win32" ? "python" : "python3";

// printed by mt/httpd.py when it accepts connections
const READY_MESSAGE = "Model transformation server listening on port";

/** Copy a stream of the Python process to ours, in color on a terminal **/
function __forward(from, to, colorCode)
{
    from.on("data", chunk => {
        to.write(to.isTTY ? "\x1b[" + colorCode + "m" + chunk + "\x1b[0m" : chunk);
    });
}

/** Run the model transformation server as a child process.
 *  startServer(): called when the child accepts connections
 *  closeServer(callback): called on SIGINT or SIGTERM, before stopping the child
 **/
function run_with_python(startServer, closeServer)
{
    let ready = false;
    let stopping = false;

    // -u: show the output immediately, and not when a buffer is full
    const python = _cp.spawn(PYTHON, ["-u", _path.join(__dirname, "mt", "main.py")],
        {stdio: ["ignore", "pipe", "pipe"]});
    __forward(python.stdout, process.stdout, "33"); // yellow
    __forward(python.stderr, process.stderr, "91"); // red

    let output = "";
    python.stdout.on("data", function waitUntilReady(chunk) {
        output += chunk;
        if (output.includes(READY_MESSAGE)) {
            python.stdout.removeListener("data", waitUntilReady);
            ready = true;
            if (!stopping)
                startServer();
        }
    });

    python.on("error", err => {
        logger.error("Could not run the model transformation server: " + err.message);
        if (!ready)
            process.exit(1);
    });

    // "close" and not "exit": the output is then complete
    python.on("close", (code, signal) => {
        if (stopping)
            return;
        logger.error("The model transformation server stopped (" + (signal || "exit code " + code) + ")");
        // once started, AToMPM stays usable for everything but transformations
        if (!ready)
            process.exit(1);
    });

    // also reached after an uncaught exception
    process.on("exit", () => python.kill("SIGKILL"));

    function stop()
    {
        if (stopping) {
            logger.info("Forced shutdown");
            process.exit(1);
        }
        stopping = true;
        // Ctrl+C also reaches Python, which prints a traceback
        python.stderr.removeAllListeners("data");
        logger.info("Shutting down... Press Ctrl+C again to force it.");
        closeServer(() => {
            if (python.exitCode !== null || python.signalCode !== null)
                process.exit(0);
            python.on("exit", () => process.exit(0));
            python.kill("SIGTERM");
        });
    }
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
}

module.exports = { run_with_python };
