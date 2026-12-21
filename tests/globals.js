const fs = require('fs');
const { spawnSync } = require('child_process');

// local wall-clock time, HH:MM:SS.mmm, matching the server log (logger.js)
function format_time(ms) {
    const d = new Date(ms);
    const pad = (n, w) => String(n).padStart(w, '0');
    return pad(d.getHours(), 2) + ":" + pad(d.getMinutes(), 2) + ":" +
        pad(d.getSeconds(), 2) + "." + pad(d.getMilliseconds(), 3);
}

module.exports = {
    // check waitFor*/expect conditions every 100ms instead of Nightwatch's
    // default 500ms, so each wait ends soon after the UI is ready
    // (timeouts are unchanged)
    waitForConditionPollInterval: 100,

    // Runs once per test file: write the browser console of the whole file
    // to logs/<test file>_browser.log (next to its _node.log and
    // _nightwatch.log), replacing the previous run's.
    afterEach(browser, done) {
        // a suite whose `after` already ended the session has no log to get
        if (!browser.sessionId) {
            done();
            return;
        }
        const module = (browser.currentTest && browser.currentTest.module) || 'unknown';
        // run_tests.sh --virtual-display: the whole screen, with the browser's
        // own dialogs, which page screenshots leave out
        if (process.env.VIRTUAL_DISPLAY) {
            const dir = './screenshots/' + module;
            fs.mkdirSync(dir, { recursive: true });
            const shot = spawnSync('import', ['-window', 'root', dir + '/whole_screen.png'], { timeout: 10000 });
            if (shot.error || shot.status !== 0) {
                console.warn("No whole-screen screenshot: " + (shot.error || shot.stderr));
            }
        }
        browser.getLog('browser', function (logs) {
            const lines = (logs || []).map(l =>
                format_time(l.timestamp) + " [" + (l.level && l.level.name || l.level) + "] " + l.message);
            fs.writeFileSync('./logs/' + module + '_browser.log', lines.join('\n') + '\n');
            done();
        });
    }
};
