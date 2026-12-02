@echo off
setlocal enabledelayedexpansion

echo ========================================
echo Tornado Video Editor - Android App (test)
echo ========================================
echo.

cd /d "%~dp0"

where java >nul 2>&1 || (
    echo ERROR: Java JDK not found on PATH.
    exit /b 1
)

echo Running unit tests...
call gradlew.bat test
if errorlevel 1 (
    echo.
    echo TESTS FAILED (or emulator/device prerequisite missing).
    exit /b 1
)

echo.
echo TESTS PASSED.
endlocal
