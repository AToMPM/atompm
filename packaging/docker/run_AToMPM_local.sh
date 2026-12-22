#!/bin/bash
# Starts AToMPM in the Docker container. If one server stops, the container stops too.

trap 'kill $(jobs -p) 2>/dev/null' EXIT
trap 'exit 0' INT TERM

python3 mt/main.py &
node httpwsd.js &

wait -n
