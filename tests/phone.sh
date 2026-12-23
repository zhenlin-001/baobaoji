#!/bin/bash
# 模拟手机上：正式包能打开；测试包连上本机服务器，登录、拍照、后台取到提醒并弹通知
set -ex
P=com.shuaxinzhixing.baobao; mkdir -p phone; adb wait-for-device; adb install android/app/build/outputs/apk/release/app-release.apk
adb logcat -c; adb shell am start -W -n $P/.MainActivity; sleep 12; adb exec-out screencap -p > phone/open.png; adb shell dumpsys activity activities | grep -m1 "ResumedActivity.*$P"
adb shell am start -W -a $P.SAY -n $P/.MainActivity; sleep 3; adb logcat -d > phone/log.txt; ! grep -E "FATAL EXCEPTION|chromium.*Uncaught" phone/log.txt
adb uninstall $P; adb install android/app/build/outputs/apk/debug/app-debug.apk; adb logcat -c; python3 tests/phone.py; adb logcat -d > phone/log2.txt; ! grep -E "FATAL EXCEPTION|chromium.*Uncaught" phone/log2.txt; echo "模拟手机通过"
