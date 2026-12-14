#!/usr/bin/env bash
set -euo pipefail
export PATH=$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH
test -w /dev/kvm || sudo chmod a+rw /dev/kvm
system="system-images;android-${API:-35};google_apis;x86_64"
sdkmanager "$system" "platforms;android-35" "build-tools;35.0.0" "emulator" >/tmp/sdk.log 2>&1 || { tail -c 600 /tmp/sdk.log; exit 1; }
export ANDROID_USER_HOME=$HOME/.android
export ANDROID_AVD_HOME=$ANDROID_USER_HOME/avd
mkdir -p "$ANDROID_AVD_HOME"
echo no | avdmanager create avd -f -n qa -k "$system" -p "$ANDROID_AVD_HOME/qa.avd" -d pixel_5 >/tmp/avd.log 2>&1 || { tail -c 700 /tmp/avd.log; exit 1; }
test -s "$ANDROID_AVD_HOME/qa.avd/config.ini" || { tail -c 600 /tmp/avd.log; exit 1; }
if ! test -s "$ANDROID_AVD_HOME/qa.ini"; then
  printf "avd.ini.encoding=UTF-8\npath=%s/qa.avd\ntarget=android-%s\n" "$ANDROID_AVD_HOME" "${API:-35}" >"$ANDROID_AVD_HOME/qa.ini"
fi
emulator -list-avds | grep -w qa
emulator -avd qa -no-window -no-audio -no-boot-anim -no-snapshot -no-metrics -gpu swiftshader -camera-back none -camera-front none -memory 3072 -cores 2 >emu.log 2>&1 &
trap 'timeout 5 adb logcat -d AndroidRuntime:E "*:S" >errors.log || true; timeout 6 adb emu kill >/dev/null 2>&1 || true' EXIT
d=$(mktemp -d)
(cd release && sha256sum -c all-file-viewer-1.4.0-android.apk.sha256)
bash qa/android/build.sh "$d"
timeout 130 adb wait-for-device
for n in $(seq 1 100); do
  if adb shell getprop sys.boot_completed | grep -q 1; then break; fi
  sleep 2
done
adb shell input keyevent 82
adb shell settings put global window_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put system screen_off_timeout 1800000
adb shell wm size 720x1280
adb shell wm density 280
adb install -r "$d/app.apk"
adb install -r "$d/qa.apk"
echo "::notice::Android $(adb shell getprop ro.build.version.release) $(adb shell getprop ro.product.cpu.abi) $(adb shell dumpsys webviewupdate |grep 'Current WebView package'|head -1)"
adb logcat -c
timeout 600 adb shell am instrument -w -r local.viewerqa/.Run | tee android.log
python3 - <<'PY'
import re
from pathlib import Path
s=Path('android.log').read_text()
passed=re.findall(r'QA (?!extra)(\w+) PASS',s)
fail=re.findall(r'QA (?!extra)(\w+) FAIL',s)
print(f"::notice::Android {len(passed)}/55. Failed {fail}. Passed {passed}")
for k in ('wbmp','heic','heif','ts'):
    print('::notice::'+' '.join(re.findall('QA '+k+' .*',s))[:220])
print('::notice::Seek positions (ms) '+str(re.findall(r'QA (\w+) PASS 400x240 seek ([-0-9]+)',s)))
for k in ('extraAVC','extraMPEG2'):
    print('::notice::'+' '.join(re.findall('QA '+k+' .*',s))[:200])
print("::notice::Resume activeSeek after250ms "+str(re.findall(r'QA (\w+) PASS 400x240 seek [^\n]+?resume ([-0-9]+) playing ([-0-9]+) delayed ([-0-9]+)',s)))
for k in fail[:1]:
    print('::notice::'+' '.join(re.findall('QA '+k+' .*',s))[:220])
for ext in ('extraAVC','extraMPEG2'):
    assert re.search('QA '+ext+' PASS',s)
assert len(set(passed))==55
PY
