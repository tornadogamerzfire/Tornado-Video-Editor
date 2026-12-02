@echo off
setlocal enabledelayedexpansion

echo ========================================
echo Tornado Video Editor - Android App (package)
echo ========================================
echo.

cd /d "%~dp0"

:: 1. Locate Android project
if not exist "app\build.gradle" (
    echo ERROR: Android project not found at %~dp0
    exit /b 1
)
echo [1/9] Android project located

:: 2. Check Java and Android SDK
if defined JAVA_HOME (
    if not exist "%JAVA_HOME%\bin\java.exe" (
        echo ERROR: JAVA_HOME is set to "%JAVA_HOME%" but bin\java.exe was not found.
        echo        Set JAVA_HOME to a JDK 17 or newer installation.
        exit /b 1
    )
    echo INFO: JAVA_HOME=%JAVA_HOME%
    "%JAVA_HOME%\bin\java.exe" -version 2>&1 | findstr /c:"version"
) else (
    where java >nul 2>&1
    if errorlevel 1 (
        echo ERROR: Java JDK not found. Install JDK 17+ and set JAVA_HOME.
        exit /b 1
    )
    echo WARN: JAVA_HOME is not set; Gradle will use java from PATH. JDK 17+ is required.
    java -version 2>&1 | findstr /c:"version"
)

if not defined ANDROID_SDK_ROOT if defined ANDROID_HOME set ANDROID_SDK_ROOT=%ANDROID_HOME%
if not defined ANDROID_SDK_ROOT (
    echo WARN: ANDROID_SDK_ROOT is not set. Set it to your Android SDK location.
    echo       APK build requires the Android SDK.
) else (
    echo INFO: ANDROID_SDK_ROOT=%ANDROID_SDK_ROOT%
)
echo [2/9] Java + Android SDK checked

:: 3. Check Gradle wrapper
if not exist "gradlew" (
    echo ERROR: gradlew not found.
    exit /b 1
)
if not exist "gradle\wrapper\gradle-wrapper.jar" (
    echo ERROR: Gradle wrapper JAR missing. Run "gradle wrapper" to generate it.
    exit /b 1
)
echo [3/9] Gradle wrapper present

:: 4. Validate configuration
if not exist "local.properties" (
    echo WARN: local.properties missing. Create it with sdk.dir=...
)
echo [4/9] Configuration checked

:: 5. Run tests
echo [5/9] Running tests...
call gradlew.bat test
if errorlevel 1 (
    echo ERROR: Tests failed.
    exit /b 1
)

:: 6. Build release APK (requires Android SDK)
if not defined ANDROID_SDK_ROOT (
    echo SKIP: Release APK build skipped - ANDROID_SDK_ROOT is not set.
    echo       Install the Android SDK and set ANDROID_SDK_ROOT to build the APK.
    goto copy_artifacts
)
echo [6/9] Building release APK...
call gradlew.bat assembleRelease
if errorlevel 1 (
    echo ERROR: Release build failed.
    exit /b 1
)

:: 7. Copy APK to Application/Android/
set OUT=app\build\outputs\apk\release
if not exist "%OUT%" (
    echo ERROR: Expected APK output folder not found: %OUT%
    exit /b 1
)
set APK=
set APKNAME=
for %%f in ("%OUT%\*.apk") do if exist "%%f" (
    set APK=%%f
    set APKNAME=%%~nxf
)
if not defined APK (
    echo ERROR: No APK produced.
    exit /b 1
)

:copy_artifacts
set ROOT=..\Application\Android
if not exist "%ROOT%" mkdir "%ROOT%"
if defined APK (
    copy /Y "%APK%" "%ROOT%\" >nul
    if errorlevel 1 (
        echo ERROR: Could not copy the APK to %ROOT%.
        exit /b 1
    )
    echo [7/9] APK copied to %ROOT%\%APKNAME%
    if exist "app\build\outputs\apk\debug\app-debug.apk" (
        copy /Y "app\build\outputs\apk\debug\app-debug.apk" "%ROOT%\" >nul
        if errorlevel 1 (
            echo ERROR: Could not copy the debug APK to %ROOT%.
            exit /b 1
        )
        echo [7/9] Debug APK copied for local device testing.
    )
) else (
    echo [7/9] No APK built - Android SDK is required. Nothing was copied.
)

:: 8. Version + build metadata
echo [8/9] Writing Android version and checksum metadata...
if defined APK (
    powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\write-android-metadata.ps1" -ApkDirectory "%ROOT%" -Version "0.1.0" -VersionCode 1
    if errorlevel 1 (
        echo ERROR: Metadata generation failed.
        exit /b 1
    )
) else (
    echo [8/9] Metadata not regenerated - no APK was built.
)

:: 9. Verify APK and metadata
if defined APK (
    if not exist "%ROOT%\%APKNAME%" (
        echo ERROR: APK not found in output folder.
        exit /b 1
    )
    if not exist "%ROOT%\version.json" (
        echo ERROR: version.json was not generated.
        exit /b 1
    )
    if not exist "%ROOT%\SHA256.txt" (
        echo ERROR: SHA256.txt was not generated.
        exit /b 1
    )
    echo [9/9] APK verified: %ROOT%\%APKNAME%
) else (
    echo [9/9] APK not built - Android SDK is required.
)

echo.
if defined APK (
    echo Android release build complete.
) else (
    echo Android source and scripts are ready; APK build is blocked by the missing Android SDK.
)
endlocal
