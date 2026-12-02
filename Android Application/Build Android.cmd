@echo off
rem Build the Tornado Android app: unit tests, debug APK, release (unsigned) APK.
rem Adjust JAVA_HOME / ANDROID_HOME below if your SDK lives elsewhere.
setlocal
cd /d "%~dp0"

if not defined JAVA_HOME set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
if not defined ANDROID_HOME set "ANDROID_HOME=C:\Users\GP ARWAL\AppData\Local\Android\Sdk"
if not defined ANDROID_SDK_ROOT set "ANDROID_SDK_ROOT=%ANDROID_HOME%"

echo Using JAVA_HOME=%JAVA_HOME%
echo Using ANDROID_HOME=%ANDROID_HOME%

call gradlew.bat --no-daemon testDebugUnitTest assembleDebug assembleRelease
set EXIT=%ERRORLEVEL%
if not "%EXIT%"=="0" (
  echo Android build failed with exit code %EXIT%.
  exit /b %EXIT%
)
echo Android build succeeded.
exit /b 0
