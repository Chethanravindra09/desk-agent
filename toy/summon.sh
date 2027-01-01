#!/bin/sh
# Run by the keyboard shortcut: call Pip over, starting him first if he is not running.
summon() { curl -sf -m 2 -X POST http://127.0.0.1:3210/summon >/dev/null; }
summon && exit 0
systemctl --user start pip-toy.service
for _ in 1 2 3 4 5 6 7 8; do sleep 0.5; summon && exit 0; done
