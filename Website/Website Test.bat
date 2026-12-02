@echo off
setlocal enabledelayedexpansion

echo ========================================
echo Tornado Video Editor - Website (test)
echo ========================================
echo.

cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed or not on PATH.
    exit /b 1
)

if not exist "node_modules\.bin\vitest.cmd" (
    echo Installing locked dependencies with npm ci...
    call npm ci --no-audit --no-fund
    if errorlevel 1 (
        echo ERROR: npm ci failed. Check network access to registry.npmjs.org.
        exit /b 1
    )
)

echo Running tests...
call npm run test
if errorlevel 1 (
    echo.
    echo TESTS FAILED.
    exit /b 1
)

echo.
echo TESTS PASSED.
endlocal
