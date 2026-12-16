#!/bin/bash
# Builds the signed Chippy APK without Gradle (aapt2 + javac + d8 + zipalign + apksigner).
# VC=1 VN=0.1.0 ./build.sh  -> apk/Chippy-<VN>.apk
set -e
cd "$(dirname "$0")"
VC=${VC:-1}; VN=${VN:-0.1.0}; OUT=apk/Chippy-$VN.apk
T=$PWD/tools; export JAVA_HOME=$T/jdk; export PATH=$JAVA_HOME/bin:$PATH
BT=$T/sdk/build-tools/34.0.0; AJ=$T/sdk/platforms/android-34/android.jar
B=apkbuild; rm -rf $B; mkdir -p $B/classes $B/assets apk
cp -r www $B/assets/www
$BT/aapt2 compile --dir android/res -o $B/res.zip
$BT/aapt2 link -o $B/base.apk -I $AJ --manifest android/AndroidManifest.xml --min-sdk-version 24 --target-sdk-version 34 --version-code $VC --version-name $VN -A $B/assets $B/res.zip
javac --release 8 -Xlint:-options -cp $AJ -d $B/classes $(find android/src -name '*.java')
$BT/d8 --lib $AJ --min-api 24 --output $B $(find $B/classes -name '*.class')
python3 -c "import zipfile; z=zipfile.ZipFile('$B/base.apk','a',zipfile.ZIP_DEFLATED); z.write('$B/classes.dex','classes.dex'); z.close()"
$BT/zipalign -f -p 4 $B/base.apk $B/aligned.apk
mkdir -p keystore
if [ ! -f keystore/chippy.jks ]; then
  PW=$(head -c 16 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 16)
  echo "$PW" > keystore/pass.txt; chmod 600 keystore/pass.txt
  keytool -genkeypair -keystore keystore/chippy.jks -storepass "$PW" -keypass "$PW" -alias chippy -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Chippy Mobile Prototype,O=Ra,C=BE" >/dev/null 2>&1
fi
PW=$(cat keystore/pass.txt)
$BT/apksigner sign --ks keystore/chippy.jks --ks-pass pass:$PW --key-pass pass:$PW --ks-key-alias chippy --out $OUT $B/aligned.apk
$BT/apksigner verify --verbose $OUT | head -5
ls -la $OUT
