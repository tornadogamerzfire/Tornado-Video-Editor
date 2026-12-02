@echo off
rem ===========================================================================
rem Deploy every Tornado Edge Function to the linked Supabase project.
rem Usage: supabase\scripts\deploy-functions.cmd [project-ref]
rem If no project ref is given, the linked project is used.
rem ===========================================================================
setlocal
cd /d "%~dp0.."

set PROJECT_REF=%1
set EXTRA=
if not "%PROJECT_REF%"=="" set EXTRA=--project-ref %PROJECT_REF%

set FAILED=0
for %%F in (admin-announcements admin-audit-logs admin-dashboard admin-models admin-releases admin-users admob-ssv-callback credit-transaction gemini-request rewarded-ad user-api-key) do (
  echo Deploying %%F...
  call supabase functions deploy %%F %EXTRA%
  if errorlevel 1 (
    echo FAIL %%F
    set FAILED=1
  ) else (
    echo OK   %%F
  )
)

if "%FAILED%"=="1" (
  echo One or more function deployments failed.
  exit /b 1
)
echo All functions deployed.
exit /b 0
