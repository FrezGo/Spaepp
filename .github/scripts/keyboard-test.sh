#!/usr/bin/env bash
# Prüft im Emulator, dass das Passwortfeld auf dem Anmeldebildschirm beim Tippen über der Tastatur bleibt.
# Die App muss frisch installiert (abgemeldet) sein und schon laufen.
set -euo pipefail

# Position des Passwortfelds: links oben rechts unten
password_field() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null
  adb exec-out cat /sdcard/ui.xml | tr '>' '\n' | grep 'password="true"' |
    sed -E 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/' | head -1
}

adb shell settings put secure show_ime_with_hard_keyboard 1

field=$(password_field || true)
if [ -z "$field" ]; then # auf kleinen Bildschirmen erst nach unten scrollen
  adb shell input swipe 100 400 100 150 500
  sleep 2
  field=$(password_field || true)
fi
[ -n "$field" ] || { echo "::error::Passwortfeld auf dem Anmeldebildschirm nicht gefunden"; exit 1; }
read -r left top right bottom <<<"$field"
echo "Passwortfeld vor dem Antippen: oben $top, unten $bottom"
adb shell input tap $(((left + right) / 2)) $(((top + bottom) / 2))
sleep 5

adb exec-out screencap -p >keyboard-test.png
keyboard=$(adb shell dumpsys window | grep -E 'type=ime .*visible=true' |
  sed -nE 's/.*frame=\[[0-9]+,([0-9]+)\]\[[0-9]+,[0-9]+\].*/\1/p' | grep -v '^0$' | head -1 || true)
[ -n "$keyboard" ] || { echo "::error::Die Tastatur ist nicht aufgegangen"; exit 1; }

field=$(password_field || true)
read -r left top right bottom <<<"${field:-0 0 0 99999}"
# uiautomator meldet nur den sichtbaren Teil, deshalb auch die Höhe prüfen (mindestens 40 dp)
density=$(adb shell wm density | grep -oE '[0-9]+' | tail -1)
min_height=$((40 * density / 160))
echo "Tastatur beginnt bei $keyboard, Passwortfeld sichtbar von $top bis $bottom (mindestens $min_height hoch)"
if [ "$bottom" -gt "$keyboard" ] || [ $((bottom - top)) -lt "$min_height" ]; then
  echo "::error::Das Passwortfeld liegt ganz oder teilweise hinter der Tastatur"
  exit 1
fi
echo "Passwortfeld bleibt über der Tastatur"
