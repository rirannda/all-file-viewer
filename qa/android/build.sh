#!/usr/bin/env bash
# Both APKs get the same throwaway test identity. The release key is never needed.
set -euo pipefail
root=$PWD
sdk=$ANDROID_HOME
bt=$sdk/build-tools/35.0.0
platform=$sdk/platforms/android-35/android.jar
d=$1
mkdir -p "$d"/{classes,dex}
python3 qa/fixtures.py "$d/assets"
for pair in libx264:aac mpeg2video:mp2; do
  name=extraAVC
  if [ "$pair" = mpeg2video:mp2 ]; then name=extraMPEG2; fi
  ffmpeg -v error -i samples/video/sun.ts -i samples/audio/notes.wav -map 0:v -map 1:a \
    -c:v "${pair%:*}" -g 12 -c:a "${pair#*:}" -ar 48000 -f mpegts "$d/assets/$name.ts"
done
javac -source 8 -target 8 -cp "$platform" -d "$d/classes" qa/android/*.java
"$bt/d8" --min-api 26 --lib "$platform" --output "$d/dex" "$d"/classes/local/viewerqa/*.class
"$bt/aapt" package -f -M qa/android/AndroidManifest.xml -A "$d/assets" -I "$platform" -F "$d/test.apk"
(cd "$d/dex" && "$bt/aapt" add ../test.apk classes.dex)
"$bt/zipalign" -f 4 "$d/test.apk" "$d/driver.apk"
cd "$d"
keytool -genkeypair -alias qa -keystore qa.jks -keyalg RSA -keysize 2048 -validity 2 -storepass ephemeral -keypass ephemeral -dname "CN=QA"
sign(){
  "$bt/apksigner" sign --ks qa.jks --ks-pass pass:ephemeral --out "$2" "$1"
  "$bt/apksigner" verify "$2"
}
sign driver.apk qa.apk
sign "$root/release/all-file-viewer-1.4.0-android.apk" app.apk
python3 - "$root/release/all-file-viewer-1.4.0-android.apk" <<'PY'
import sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as a,zipfile.ZipFile('app.apk') as b:
    def contents(z):
        return {k for k in z.namelist() if not k.startswith("META-INF/")}
    assert contents(a)==contents(b)
    assert all(a.read(f)==b.read(f) for f in contents(a))
    print("APK resources, code and manifest match release")
PY
