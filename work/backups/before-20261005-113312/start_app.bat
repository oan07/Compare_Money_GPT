@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Aun Management - Portable SQLite Financial Platform
echo ========================================================
echo   Aun Management - Modern Financial Platform (SQLite)
echo ========================================================

rem Prefer an explicit override or project-local runtime; never change global PATH.
set "PHP_CMD="
if defined COMPARE_MONEY_PHP call :try_php "%COMPARE_MONEY_PHP%"
if defined PHP_CMD goto ready
call :try_php "%~dp0runtime\php\php.exe"
if defined PHP_CMD goto ready
call :try_php "%~dp0php\php.exe"
if defined PHP_CMD goto ready
for /f "delims=" %%P in ('where php.exe 2^>nul') do call :try_php "%%P"
if defined PHP_CMD goto ready
call :try_php "C:\xampp\php\php.exe"
call :try_php "D:\xampp\php\php.exe"
for /d %%P in ("C:\laragon\bin\php\php*" "D:\laragon\bin\php\php*") do call :try_php "%%P\php.exe"
if defined PHP_CMD goto ready

echo [ERROR] No compatible PHP found. PHP 8.1+ with pdo_sqlite and mbstring is required.
echo Install PHP 8.2/8.3 in runtime\php, or set COMPARE_MONEY_PHP to its php.exe.
goto failed

:ready
echo [OK] Using PHP: "%PHP_CMD%"
"%PHP_CMD%" -r "echo '[OK] PHP ', PHP_VERSION, ' / pdo_sqlite + mbstring', PHP_EOL;"
if /i "%~1"=="--check" exit /b 0
rem Refuse to open an unrelated service if the port is already occupied.
powershell.exe -NoProfile -Command "if (@([System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object Port -eq 8000).Count) { exit 1 }"
if errorlevel 1 (
    echo [ERROR] Port 8000 is already in use. Close the existing server and try again.
    goto failed
)
echo [OK] Database: "%~dp0db\database.sqlite"
echo [OK] Starting http://localhost:8000 - keep this window open. Ctrl+C stops the server.
rem Open the browser only after PHP responds, not before the server starts.
if /i not "%~1"=="--no-browser" start "" /b powershell.exe -NoProfile -WindowStyle Hidden -Command "for ($i=0; $i -lt 30; $i++) { try { $r=Invoke-RestMethod 'http://localhost:8000/index.php?api_check=1' -TimeoutSec 1; if ($r.status -eq 'online' -and $r.sqlite -eq 'enabled') { Start-Process 'http://localhost:8000'; exit } } catch {}; Start-Sleep -Milliseconds 500 }"
pushd "%~dp0"
"%PHP_CMD%" -S localhost:8000 -t "%~dp0."
set "APP_EXIT=%ERRORLEVEL%"
popd
if /i not "%~1"=="--no-browser" pause
exit /b %APP_EXIT%

:try_php
if defined PHP_CMD exit /b 0
if not exist "%~1" exit /b 0
echo [CHECK] "%~1"
"%~1" -r "echo 'PHP ', PHP_VERSION, ' / pdo_sqlite=', extension_loaded('pdo_sqlite') ? 'yes' : 'no', ' / mbstring=', extension_loaded('mbstring') ? 'yes' : 'no', PHP_EOL; exit(PHP_VERSION_ID >= 80100 && extension_loaded('pdo_sqlite') && extension_loaded('mbstring') ? 0 : 1);"
if errorlevel 1 (
    echo [SKIP] This PHP does not meet the requirements. Continuing search...
    exit /b 0
)
set "PHP_CMD=%~1"
exit /b 0

:failed
if /i "%~1"=="--check" exit /b 1
if /i "%~1"=="--no-browser" exit /b 1
pause
exit /b 1
