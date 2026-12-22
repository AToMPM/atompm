# Developing and Testing AToMPM

This document contains instructions and tips for developing and testing AToMPM.

## Setting Up Development Environment

Any Javascript IDE/editor can be used to develop AToMPM. Current options include:
* [https://code.visualstudio.com/](https://code.visualstudio.com/) Free and open-source.
* [https://atom.io/](https://atom.io/) Free and open-source
* [https://www.jetbrains.com/webstorm/](https://www.jetbrains.com/webstorm/) Proprietary and non-free. Can obtain student license for free: [https://www.jetbrains.com/community/education/#students](https://www.jetbrains.com/community/education/#students)

Follow the tool's documentation for setting up a new project and importing AToMPM's files.

Currently, there is no style guide for AToMPM code. In the future, the [Prettier](https://prettier.io/) tool will most likely be used.

## Testing
The tests in `tests/` control AToMPM through a Chrome browser. Run all of them in number order, stopping at the first failure, with:

```bash
./run_tests.sh --headless
```

Or run one test file:

```bash
./run_tests.sh --headless tests/030_model_test.js
```

The script starts the AToMPM server, the model transformation server and chromedriver, and stops them at the end. It replaces `users/testuser` with a fresh copy at the start of each test file.

Tests 070 and 080 use what test 060 builds, so they continue with the `testuser` that a passed run of 060 left, or run 060 first. After changing test 060 or the code it tests, run it again yourself.

The test numbers are spaced out to leave room for new tests. A new `tests/NNN_name_test.js` is picked up automatically, also in CI.

* Without `--headless`, the browser window is shown. The screen resolution must then be high, as elements cannot be placed off-screen.
* `--repeat N` runs the test file N times and prints a table of the results.
* If chromedriver does not match your browser, set `CHROMEDRIVER_PATH` (and `CHROME_PATH` if needed). For Chromium from snap, use `CHROMEDRIVER_PATH=/snap/bin/chromium.chromedriver`.
* Logs are written to `logs/<test>_*.log` and screenshots to `screenshots/<test>/`.

### Running several checkouts at once

Tests can run at the same time in different checkouts or git worktrees, but only one run at a time in each. Each run uses the first free set of ports, and prints it at the start:

| | Default | Next set | Environment variable |
|---|---|---|---|
| AToMPM server | 8124 | 8134 | `ATOMPM_PORT` |
| Model transformation server | 8125 | 8135 | `ATOMPM_MT_PORT` |
| chromedriver (tests only) | 4444 | 4454 | `CHROMEDRIVER_PORT` |

Set the variables to choose the ports yourself. To start AToMPM by hand on other ports, set the first two for both servers:

```bash
ATOMPM_PORT=8134 ATOMPM_MT_PORT=8135 node httpwsd.js
```

```bash
ATOMPM_PORT=8134 ATOMPM_MT_PORT=8135 python3 mt/main.py
```

## Dependency Updates

Dependabot (`.github/dependabot.yml`) opens a pull request each month with the minor and patch updates of the npm packages, and separate ones for security fixes. When the tests pass, the `merge-dependabot` job in `.github/workflows/atompm_test.yml` merges it. Security fixes that need a major version wait for a maintainer. Other major versions are not proposed: check for them with `npm outdated`.

The Python packages in `mt/requirements.txt` are updated by hand.

The Windows package has its own versions of Python and Node.js, at the top of `packaging/package.sh`. Update them, with their checksums, before a release.

## Making a Release

1. Update the version number in `client/constants.js`, `doc/conf.py` and `package.json`, and push this to GitHub.
2. Create a tag for the version, such as `git tag v0.10.0`, and push it. GitHub then publishes the Docker image and builds the Windows package.
3. When the `PackagePortable` workflow has finished, download `atompm-portable.zip` from the page of its run, and try it on a Windows computer.
4. Create a release on GitHub, and attach `atompm-portable.zip` to it.

To build the Windows package yourself, commit your changes and run `packaging/package.sh` on Linux. It creates `build/atompm-portable.zip`. To test a branch on GitHub's Windows computers, start the `PackagePortable` workflow by hand for that branch.

## Architecture

An architectural diagram is available in the documentation as `./doc/img/architecture.png`. It describes the major components of the client/server architecture of AToMPM, and indicates the type and pattern of communication.

## Debug Messages

To see debug messages of the communication between AToMPM components, run the server with the command `node httpwsd.js --log=DEBUG`. This will command the server to produce debug information in the Mermaid format.

Then, navigate to [https://mermaid.live](https://mermaid.live) and paste in the debug info.

Example:
```mermaid
sequenceDiagram
client  -)  server : http <br/>POST<br/>/Formalisms/__LanguageSyntax__/SimpleClassDiagram/SimpleClassDiagram.defaultIcons/ClassIcon.type?wid=2&cid=6b11ef3d-7120-4ec6-9e02-953124be22c4 <br/> httpwsd.js(  47)
server  ->>  session_mngr : fcn call _ 'message' <br/> session_manager.js( 280)
client  -)  server : http <br/>POST<br/>/Formalisms/__LanguageSyntax__/SimpleClassDiagram/SimpleClassDiagram/Class.type?wid=3 <br/> httpwsd.js(  47)
server  ->>  session_mngr : fcn call _ 'message' <br/> session_manager.js( 280)
Note right of /asworker3 : socketio _ 'sending chglg'+ <br/>{"changelog":[{"op":"MKNODE"}],"hitchhiker":["pos"]} <br/> session_manager.js( 379)
client  -)  server : http <br/>POST<br/>/GET//Formalisms/__LanguageSyntax__/SimpleClassDiagram/SimpleClassDiagram/Class/1.instance.mappings?wid=3 <br/> httpwsd.js(  47)
server  ->>  session_mngr : fcn call _ 'message' <br/> session_manager.js( 280)
Note right of /csworker2 : socketio _ 'sending chglg'+ <br/>{"changelog":[{"op":"MKNODE"},{"op":"CHATTR"},{"op":"CHATTR"},{"op":"CHATTR"}],"hitchhiker":[]} <br/> session_manager.js( 379)
```
