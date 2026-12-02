@echo off
setlocal enabledelayedexpansion

echo ========================================
echo Tornado Video Editor - Android App (dev)
echo ========================================
echo.

cd /d "%~dp0"

where java >nul 2>&1 || (
    echo ERROR: Java JDK not found. Install Java 17 JDK.
    exit /b 1
)

if not defined ANDROID_SDK_ROOT (
    echo WARN: ANDROID_SDK_ROOT not set. Set it to your Android SDK location.
)

echo Starting Android development workflow...
call gradlew.bat :app:assembleDebug
if errorlevel 1 (
    echo ERROR: Debug build failed.
    exit /b 1
)

echo Debug build complete. Install to an emulator/device with:
echo   call gradlew.bat :app:installDebug
endlocal
