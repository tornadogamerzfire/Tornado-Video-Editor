@echo off
setlocal enabledelayedexpansion

echo ========================================
echo Tornado Video Editor - Website (build)
echo ========================================
echo.

cd /d "%~dp0"

:: Verify Node.js and npm
where node >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed or not on PATH.
    exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
    echo ERROR: npm is not installed or not on PATH.
    exit /b 1
)

:: Verify the actual executables, not just the node_modules folder.
:: A timed-out install can leave a partial node_modules directory behind.
if not exist "node_modules\.bin\vite.cmd" (
    echo Installing locked dependencies with npm ci...
    call npm ci --no-audit --no-fund
    if errorlevel 1 (
        echo ERROR: npm ci failed. Check network access to registry.npmjs.org.
        exit /b 1
    )
)
if not exist "node_modules\.bin\vitest.cmd" (
    echo Repairing incomplete dependency installation with npm ci...
    call npm ci --no-audit --no-fund
    if errorlevel 1 (
        echo ERROR: npm ci failed. Check network access to registry.npmjs.org.
        exit /b 1
    )
)
if not exist "node_modules\.bin\tsc.cmd" (
    echo Repairing incomplete dependency installation with npm ci...
    call npm ci --no-audit --no-fund
    if errorlevel 1 (
        echo ERROR: npm ci failed. Check network access to registry.npmjs.org.
        exit /b 1
    )
)

echo Running type check and tests...
call npm run test
if errorlevel 1 (
    echo ERROR: Tests failed. Build aborted.
    exit /b 1
)

echo Building production frontend...
call npm run build
if errorlevel 1 (
    echo ERROR: Production build failed.
    exit /b 1
)

echo.
echo Build complete. Output directory: %~dp0dist
endlocal
