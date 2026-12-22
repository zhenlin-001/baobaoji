#!/bin/bash
# 在模拟手机上装安装包：能打开、没有报错；长按图标“直接说一句”的入口也能进
set -ex
P=com.shuaxinzhixing.baobao; mkdir -p phone; adb wait-for-device; adb install android/app/build/outputs/apk/release/app-release.apk
adb logcat -c; adb shell am start -W -n $P/.MainActivity; sleep 12; adb exec-out screencap -p > phone/open.png; adb shell dumpsys activity activities | grep -m1 "ResumedActivity.*$P"
adb shell am start -W -a $P.SAY -n $P/.MainActivity; sleep 3; adb logcat -d > phone/log.txt; ! grep -E "FATAL EXCEPTION|chromium.*Uncaught" phone/log.txt; echo "模拟手机通过"
