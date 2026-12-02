@echo off
rem Sync the canonical Supabase database types into the website client.
rem Run from the repository root after changing supabase/database.types.ts.
copy /Y "supabase\database.types.ts" "Website\src\lib\database.types.ts" >nul
echo Database types synced to Website/src/lib.
