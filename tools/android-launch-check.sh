#!/usr/bin/env bash
set -euo pipefail
mkdir -p android-evidence
adb wait-for-device
adb install -r mobile/android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell am start -W -n om.masarat.app/.MainActivity > android-evidence/launch.txt
# Wait for the process to remain alive across a short rendering window.
for attempt in $(seq 1 12); do
  sleep 2
  adb shell pidof om.masarat.app > android-evidence/pid.txt
done
adb shell rm -f /sdcard/masarat-window.xml
dump_status=0
adb shell uiautomator dump /sdcard/masarat-window.xml || dump_status=$?
# Android 15 may terminate the dumper after it writes the XML.
# Require a freshly pulled, valid XML below even for that exit status.
if [ "$dump_status" -ne 0 ] && [ "$dump_status" -ne 137 ]; then
  exit "$dump_status"
fi
adb pull /sdcard/masarat-window.xml android-evidence/window.xml
adb exec-out screencap -p > android-evidence/screen.png
adb logcat -d > android-evidence/logcat.txt
python3 - <<'PY'
from pathlib import Path
import xml.etree.ElementTree as ET
launch=Path('android-evidence/launch.txt').read_text()
assert 'Status: ok' in launch, 'Activity launch failed'
xml=Path('android-evidence/window.xml').read_text()
ET.fromstring(xml)
assert 'om.masarat.app' in xml, 'App is not the displayed window'
assert 'FATAL EXCEPTION' not in Path('android-evidence/logcat.txt').read_text(), 'Runtime crash detected; review logcat'
print('Launch smoke check passed; this does not verify all app functions.')
PY
