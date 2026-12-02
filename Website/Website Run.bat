@echo off
setlocal enabledelayedexpansion

echo ========================================
echo Tornado Video Editor - Website (dev)
echo ========================================
echo.

cd /d "%~dp0"

:: Verify Node.js and npm
where node >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed or not on PATH.
    echo Install Node.js 22 LTS from https://nodejs.org/
    pause
    exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
    echo ERROR: npm is not installed or not on PATH.
    pause
    exit /b 1
)

:: Verify the Vite executable. A partial install may still contain node_modules.
if not exist "node_modules\.bin\vite.cmd" (
    echo Installing locked dependencies with npm ci...
    call npm ci --no-audit --no-fund
    if errorlevel 1 (
        echo ERROR: npm ci failed. Check network access to registry.npmjs.org.
        pause
        exit /b 1
    )
)

echo Starting development server...
call npm run dev

endlocal
