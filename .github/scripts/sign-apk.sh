#!/usr/bin/env bash
# Signiert die APK mit dem eigenen Schlüssel und einer "Schlüssel-Rotation" (APK Signature Scheme v3):
# Die APK trägt einen Nachweis, dass der alte Debug-Schlüssel den neuen Schlüssel bestätigt hat.
# Dadurch installiert Android die neue Version als ganz normales Update über die alte
# (Android 9+ prüft den neuen Schlüssel samt Nachweis, ältere Android-Versionen weiter den alten).
#
#   sign-apk.sh EINGABE.apk AUSGABE.apk NEUER.keystore
#   Umgebung: DEBUG_KEYSTORE (alter Schlüssel), NEW_KS_PASS, NEW_KEY_ALIAS, NEW_KEY_PASS
set -euo pipefail
in=$1
out=$2
newks=$3

bt=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
apksigner="$bt/apksigner"
echo "apksigner aus $bt"

# Der Debug-Schlüssel aus der React-Native-Vorlage (öffentlich bekannt, damit wurden alle bisherigen Versionen signiert)
export DEBUG_PASS=android
old=(--ks "$DEBUG_KEYSTORE" --ks-key-alias androiddebugkey --ks-pass env:DEBUG_PASS --key-pass env:DEBUG_PASS)
new=(--ks "$newks" --ks-key-alias "$NEW_KEY_ALIAS" --ks-pass env:NEW_KS_PASS --key-pass env:NEW_KEY_PASS)

lineage=$(mktemp)
"$apksigner" rotate --out "$lineage" --old-signer "${old[@]}" --new-signer "${new[@]}"
"$apksigner" sign "${old[@]}" --next-signer "${new[@]}" --lineage "$lineage" \
  --rotation-min-sdk-version 28 --out "$out" "$in"
rm -f "$lineage"

"$apksigner" verify --verbose --print-certs "$out" | grep -E "Verified using|Signer|certificate SHA-256|lineage" || true
"$apksigner" verify "$out"
