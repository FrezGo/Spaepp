#!/usr/bin/env bash
# Prüft im Emulator, dass die neue APK als Update über die zuletzt veröffentlichte Version passt,
# so wie es auf den Handys der Familie passiert (ohne Deinstallieren, Daten bleiben).
#   update-test.sh NEU.apk [ROTATIONSTEST.apk]
set -euo pipefail
new=$1
rotation=${2:-}
pkg=de.frezgo.spaepp

if ! gh release download --repo "$GITHUB_REPOSITORY" --pattern '*.apk' --output old.apk 2>/dev/null; then
  echo "Noch keine veröffentlichte Version, Update-Test übersprungen"
  exit 0
fi

if [ -n "$rotation" ] && [ -f "$rotation" ]; then
  echo "== Schlüsselwechsel-Test: alte Version, dann Test-APK mit neuem Schlüssel drüber"
  adb uninstall "$pkg" >/dev/null 2>&1 || true
  adb install old.apk
  adb install -r "$rotation"
  adb uninstall "$pkg"
fi

echo "== Update-Test: alte Version installieren, neue drüber"
adb uninstall "$pkg" >/dev/null 2>&1 || true
adb install old.apk
adb install -r "$new"
echo "Update über die alte Version klappt"
