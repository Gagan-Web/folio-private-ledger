#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK directory}"
bt="$(find "$sdk/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -1)"
platform="$sdk/platforms/android-35/android.jar"
mkdir -p build/classes build/dex
"$bt/aapt2" compile --dir res -o build/resources.zip
"$bt/aapt2" link -I "$platform" --manifest AndroidManifest.xml -o build/base.apk build/resources.zip
javac --release 8 -cp "$platform" -d build/classes src/FolioActivity.java
jar cf build/classes.jar -C build/classes .
"$bt/d8" --min-api 24 --lib "$platform" --output build/dex build/classes.jar
(cd build/dex && zip -q ../base.apk classes.dex)
"$bt/zipalign" -f 4 build/base.apk build/aligned.apk
"$bt/apksigner" sign --ks "$FOLIO_KEYSTORE" --ks-pass env:FOLIO_STORE_PASS --out build/Folio.apk build/aligned.apk
"$bt/apksigner" verify --verbose --print-certs build/Folio.apk
"$bt/aapt" dump badging build/Folio.apk | head -c 5000
