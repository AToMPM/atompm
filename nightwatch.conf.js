/* This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
*  Copyright 2011 by the AToMPM team
*  See COPYING, COPYING.lesser, and README.md for full details
*/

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
        port: 4444,
        cli_args: [],
        log_path: 'logs'
    },

    test_settings: {
        default: {
            disable_error_log: false,
            detailed_output: true,
            output_timestamp: true,
            launch_url: 'http://localhost:8124/atompm',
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
                    args: ['disable-gpu']
                },
                'goog:chromeOptions': {
                    binary: process.env.CHROME_PATH || undefined,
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
                    ],
                    // Chrome's trace of each input event's path from the
                    // DevTools Input domain to the page, and (content) when
                    // the tab starts and stops ignoring input
                    // (WebContentsImpl::IgnoreInputEvents); tests/globals.js
                    // writes it to logs/<test>_trace.json
                    perfLoggingPrefs: {
                        enableNetwork: false,
                        enablePage: false,
                        traceCategories: 'input,latencyInfo,content'
                    }
                },
                'goog:loggingPrefs': { browser: 'ALL', performance: 'ALL' }
            }
        }
    }
};




