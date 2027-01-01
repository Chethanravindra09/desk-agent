#!/bin/sh
# Builds the dashboard and sets it and the desktop character up to start at login.
# Linux with systemd user services; the keyboard shortcut is set on GNOME only.
#
#   ./install.sh            install, or update after pulling new code or changing .env.local
#   ./install.sh --remove   stop and remove the services and the shortcut (tasks and settings stay)
set -eu

DIR=$(cd "$(dirname "$0")" && pwd)
UNITS="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
SCHEMA=org.gnome.settings-daemon.plugins.media-keys
KEY=/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/pip/
has_gnome_keys() { command -v gsettings >/dev/null 2>&1 && gsettings get $SCHEMA custom-keybindings >/dev/null 2>&1; }

if [ "${1:-}" = --remove ]; then
  systemctl --user disable --now pip-toy.service daily-dashboard.service 2>/dev/null || true
  rm -f "$UNITS/pip-toy.service" "$UNITS/daily-dashboard.service"
  systemctl --user daemon-reload
  if has_gnome_keys; then
    list=$(gsettings get $SCHEMA custom-keybindings | sed "s#, '$KEY'##; s#'$KEY', ##; s#'$KEY'##")
    gsettings set $SCHEMA custom-keybindings "$list"
    gsettings reset-recursively "$SCHEMA.custom-keybinding:$KEY"
  fi
  echo "Removed the services and the shortcut. Your tasks (data/) and settings (.env.local, pip-rules.md) are untouched."
  exit 0
fi

command -v node >/dev/null || { echo "Node.js 22 or newer is needed: https://nodejs.org" >&2; exit 1; }
command -v systemctl >/dev/null || { echo "systemd is needed for auto-start. Without it, run: npm run build && npm start, and npm run toy" >&2; exit 1; }

cd "$DIR"
[ -f .env.local ] || { cp .env.example .env.local; echo "Created .env.local (settings)"; }
[ -f pip-rules.md ] || { cp pip-rules.example.md pip-rules.md; echo "Created pip-rules.md (the agent's rules: edit freely)"; }
npm install
npm run build

NODE_BIN=$(dirname "$(command -v node)")
mkdir -p "$UNITS"
cat > "$UNITS/daily-dashboard.service" <<EOF
[Unit]
Description=Daily dashboard (tasks and the agent) on http://127.0.0.1:3000

[Service]
WorkingDirectory=$DIR
Environment=NODE_ENV=production PATH=$NODE_BIN:/usr/local/bin:/usr/bin:/bin
ExecStart=$(command -v npm) start
Restart=always
RestartSec=10
# safety cap: if memory ever grows past this (a leak), the service is restarted rather than slowing the laptop
MemoryHigh=1200M
MemoryMax=1800M

[Install]
WantedBy=default.target
EOF
cat > "$UNITS/pip-toy.service" <<EOF
[Unit]
Description=Desktop character for the daily dashboard
After=graphical-session.target daily-dashboard.service
PartOf=graphical-session.target

[Service]
WorkingDirectory=$DIR
Environment=PATH=$NODE_BIN:/usr/local/bin:/usr/bin:/bin
ExecStart=$DIR/node_modules/.bin/electron --ozone-platform=x11 toy/main.js
# "Quit" exits cleanly and stays quit; only a crash restarts him
Restart=on-failure
RestartSec=5
MemoryHigh=900M
MemoryMax=1200M

[Install]
WantedBy=graphical-session.target
EOF
systemctl --user daemon-reload
systemctl --user enable daily-dashboard.service pip-toy.service
systemctl --user restart daily-dashboard.service
systemctl --user restart pip-toy.service || echo "The desktop character starts at your next graphical login."

if has_gnome_keys; then
  list=$(gsettings get $SCHEMA custom-keybindings)
  case "$list" in
    *"'$KEY'"*) ;;
    "@as []" | "[]") gsettings set $SCHEMA custom-keybindings "['$KEY']" ;;
    *) gsettings set $SCHEMA custom-keybindings "${list%]}, '$KEY']" ;;
  esac
  gsettings set "$SCHEMA.custom-keybinding:$KEY" name 'Call the desktop agent'
  gsettings set "$SCHEMA.custom-keybinding:$KEY" command "$DIR/toy/summon.sh"
  # keep a shortcut you have already changed
  [ "$(gsettings get "$SCHEMA.custom-keybinding:$KEY" binding)" != "''" ] || gsettings set "$SCHEMA.custom-keybinding:$KEY" binding '<Control><Alt>p'
  echo "Shortcut: $(gsettings get "$SCHEMA.custom-keybinding:$KEY" binding) calls the character."
else
  echo "No GNOME shortcut set. Bind a key of your choice to: $DIR/toy/summon.sh"
fi

echo "Done. Dashboard: http://127.0.0.1:3000"
