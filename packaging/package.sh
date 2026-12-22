#!/bin/bash
# Builds the portable Windows version of AToMPM, on Linux, from the last commit:
#     packaging/package.sh
# The result is build/atompm-portable.zip. Needs git, curl, zip, unzip, npm, and
# python3 with pip.

set -euo pipefail

# Versions to bundle. The checksums are published by python.org (in the .spdx.json
# file next to the zip) and nodejs.org (in SHASUMS256.txt).
python_version=3.14.8
python_sha256=a93abe456ab01bd96d7a085b3cdb6566b3063f4241360d114142fbdb07f0a310
node_version=24.24.0
node_sha256=97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc
# the Visual C++ files that igraph needs, which not every Windows computer has
msvc_runtime_version=14.51.36231

cd "$(dirname "$0")/.."
mkdir -p build/downloads
downloads=$PWD/build/downloads
target=$PWD/build/atompm-portable
rm -rf "$target" "$target.zip"
mkdir -p "$target/platform/Python/Lib/site-packages" "$target/atompm"

download() {
    local url=$1 sha256=$2
    local file=$downloads/${url##*/}
    if ! echo "$sha256  $file" | sha256sum --check >/dev/null 2>&1; then
        echo "Downloading $url"
        curl --fail --silent --show-error --location --output "$file" "$url"
        echo "$sha256  $file" | sha256sum --check --quiet
    fi
}

echo "Adding AToMPM..."
git archive HEAD | tar -x -C "$target/atompm"
rm -rf "$target/atompm/.github"
(cd "$target/atompm" && npm install --omit=dev --no-audit --no-fund)
# npm runs on Linux here, so a compiled package would not work on Windows
if find "$target/atompm/node_modules" -name '*.node' | grep .; then
    echo "These npm packages are compiled for Linux."
    exit 1
fi

echo "Adding Node.js..."
download "https://nodejs.org/dist/v$node_version/node-v$node_version-win-x64.zip" $node_sha256
unzip -q "$downloads/node-v$node_version-win-x64.zip" -d "$target/platform"
mv "$target/platform/node-v$node_version-win-x64" "$target/platform/NodeJS"

echo "Adding Python..."
python=$target/platform/Python
download "https://www.python.org/ftp/python/$python_version/python-$python_version-embed-amd64.zip" $python_sha256
unzip -q "$downloads/python-$python_version-embed-amd64.zip" -d "$python"
python3 -m pip install --quiet --no-compile --target "$python/Lib/site-packages" \
    --platform win_amd64 --python-version "${python_version%.*}" --only-binary=:all: \
    -r mt/requirements.txt "msvc-runtime==$msvc_runtime_version"
# Windows looks for these next to python.exe
for dll in msvcp140 vcomp140; do
    mv "$python/Lib/site-packages/$dll.dll" "$python/"
done
# This version of Python imports only from the folders listed here
pth=$(echo "$python"/python*._pth)
printf '%s\r\n' "$(basename "$pth" ._pth).zip" . 'Lib\site-packages' '..\..\atompm\mt' 'import site' > "$pth"

echo "Adding batch scripts..."
for script in packaging/windows_scripts/*.bat; do
    sed 's/\r*$/\r/' "$script" > "$target/$(basename "$script")"
done

echo "Zipping..."
(cd build && zip -q -r atompm-portable.zip atompm-portable)
echo "Created build/atompm-portable.zip"
