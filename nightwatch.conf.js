/* This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
*  Copyright 2011 by the AToMPM team
*  See COPYING, COPYING.lesser, and README.md for full details
*/

// Chrome looks up each typed login in Google's list of breached passwords. For a
// match (testuser/test) it opens a "Change your password" dialog that blocks all
// input to the page and is not in page screenshots. Google doesn't always
// answer, so with this check on, tests fail only some of the time.
const prefs = { 'profile.password_manager_leak_detection': false };

module.exports = {
    src_folders: ['tests'],
    exclude: [
        'tests/globals.js',
        'tests/*_utils.js',
        'tests/mouse_tracking.js'
    ],
    page_objects_path: [],
    custom_commands_path: [],
    custom_assertions_path: [],
    globals_path: 'tests/globals.js',

    webdriver: {
        start_process: true,
        server_path: process.env.CHROMEDRIVER_PATH || require('chromedriver').path,
        port: Number(process.env.CHROMEDRIVER_PORT) || 4444,
        cli_args: [],
        log_path: 'logs'
    },

    test_settings: {
        default: {
            disable_error_log: false,
            detailed_output: true,
            output_timestamp: true,
            launch_url: `http://localhost:${process.env.ATOMPM_PORT || 8124}/atompm`,
            screenshots: {
                enabled: true,
                path: 'screenshots',
                on_failure: true,
                on_error: true
            },
            desiredCapabilities: {
                browserName: 'chrome',
                chromeOptions: {
                    binary: process.env.CHROME_PATH || undefined,
                    prefs: prefs,
                    args: ['disable-gpu']
                },
                'goog:chromeOptions': {
                    binary: process.env.CHROME_PATH || undefined,
                    prefs: prefs,
                    args: ['disable-gpu']
                },
                // keep every browser console message, for logs/<test>_browser.log
                'goog:loggingPrefs': { browser: 'ALL' }
            }
        },

        run_headless: {
            extends: 'default',
            desiredCapabilities: {
                browserName: 'chrome',
                'goog:chromeOptions': {
                    args: [
                        'headless',
                        'window-size=1920,1080',
                        'disable-gpu',
                        'no-sandbox',
                        'disable-dev-shm-usage'
                    ]
                },
                'goog:loggingPrefs': { browser: 'ALL' }
            }
        },

        // Edge, to test the Windows package (package_portable_windows.yml).
        // CHROMEDRIVER_PATH is then the path of msedgedriver.
        run_headless_edge: {
            extends: 'default',
            desiredCapabilities: {
                browserName: 'MicrosoftEdge',
                'ms:edgeOptions': {
                    prefs: prefs,
                    args: ['headless', 'window-size=1920,1080', 'disable-gpu']
                },
                'ms:loggingPrefs': { browser: 'ALL' }
            }
        },

        // run_tests.sh --virtual-display: Chrome with its window, as large as
        // the virtual screen, so a screenshot of the screen shows its dialogs
        run_virtual_display: {
            extends: 'default',
            desiredCapabilities: {
                browserName: 'chrome',
                'goog:chromeOptions': {
                    args: [
                        'ozone-platform=x11',
                        'window-position=0,0',
                        'window-size=1920,1200',
                        'disable-gpu',
                        'no-sandbox',
                        'disable-dev-shm-usage'
                    ]
                }
            }
        }
    }
};




