#!/bin/bash
set -e

PROJECT_DIR="/Users/bud_istoreicloud.com/.gemini/antigravity/scratch/srj-guardian"
PLIST_PATH="$HOME/Library/LaunchAgents/com.srj.guardian.plist"
NODE_BIN="/usr/local/bin/node"
LOG_FILE="$PROJECT_DIR/.data/service.log"

mkdir -p "$HOME/Library/LaunchAgents"
mkdir -p "$PROJECT_DIR/.data"

cat > "$PLIST_PATH" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.srj.guardian</string>
  <key>ProgramArguments</key>
  <array>
    <string>${NODE_BIN}</string>
    <string>${PROJECT_DIR}/scripts/start-all.js</string>
  </array>
  <key>WorkingDirectory</key>
  <string>${PROJECT_DIR}</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>NODE_ENV</key>
    <string>production</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>ThrottleInterval</key>
  <integer>5</integer>
  <key>StandardOutPath</key>
  <string>${LOG_FILE}</string>
  <key>StandardErrorPath</key>
  <string>${LOG_FILE}</string>
</dict>
</plist>
EOF

USER_UID=$(id -u)
launchctl bootout "gui/${USER_UID}/com.srj.guardian" 2>/dev/null || true
launchctl bootstrap "gui/${USER_UID}" "$PLIST_PATH"
launchctl kickstart -k "gui/${USER_UID}/com.srj.guardian"

echo "✅ Service com.srj.guardian berhasil dipasang dan dijalankan di background macOS (launchd)!"
