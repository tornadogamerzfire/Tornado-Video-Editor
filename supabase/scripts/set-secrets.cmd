@echo off
rem ===========================================================================
rem Set Supabase Edge Function secrets for Tornado Video Editor.
rem
rem Usage (from the repo root or supabase/):
rem   supabase\scripts\set-secrets.cmd <project-ref>
rem
rem Required before running:
rem   1. SUPABASE_SERVICE_ROLE_KEY environment variable (or paste it when
rem      prompted; it is never written to a file).
rem   2. GEMINI_API_KEY environment variable (optional server fallback).
rem   3. API_ENCRYPTION_KEY: generated once with
rem        node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
rem      and kept in a protected local file / password manager. Pass its path as
rem      the second argument, or set API_ENCRYPTION_KEY directly.
rem
rem Never commit this script's inputs, and never run it with secrets pasted
rem into the command line (they would appear in shell history).
rem ===========================================================================
setlocal
set PROJECT_REF=%1
set SECRETS_FILE=%2

if "%PROJECT_REF%"=="" (
  echo Usage: supabase\scripts\set-secrets.cmd ^<project-ref^> [secrets-file]
  exit /b 1
)

cd /d "%~dp0.."

if not defined SUPABASE_SERVICE_ROLE_KEY (
  set /p SUPABASE_SERVICE_ROLE_KEY="Paste service-role key (hidden): " <nul
)

if not defined API_ENCRYPTION_KEY (
  if "%SECRETS_FILE%"=="" (
    echo ERROR: API_ENCRYPTION_KEY is not set and no secrets file was supplied.
    exit /b 1
  )
  for /f "usebackq delims=" %%L in ("%SECRETS_FILE%") do set "%%L"
)

if "%API_ENCRYPTION_KEY%"=="" (
  echo ERROR: API_ENCRYPTION_KEY could not be loaded.
  exit /b 1
)

echo Setting API_ENCRYPTION_KEY...
call supabase secrets set API_ENCRYPTION_KEY=%API_ENCRYPTION_KEY% --project-ref %PROJECT_REF%
if errorlevel 1 exit /b 1

echo Setting SUPABASE_SERVICE_ROLE_KEY...
call supabase secrets set SUPABASE_SERVICE_ROLE_KEY=%SUPABASE_SERVICE_ROLE_KEY% --project-ref %PROJECT_REF%
if errorlevel 1 exit /b 1

if defined GEMINI_API_KEY (
  echo Setting GEMINI_API_KEY (server fallback)...
  call supabase secrets set GEMINI_API_KEY=%GEMINI_API_KEY% --project-ref %PROJECT_REF%
  if errorlevel 1 exit /b 1
) else (
  echo SKIP: GEMINI_API_KEY not set. Users can still save their own keys through the app.
)

echo Secrets set. Verify with: supabase secrets list --project-ref %PROJECT_REF%
exit /b 0
