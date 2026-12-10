@echo off
rem Bubbles (bubble_todo): double-click this file to start it on Windows (start.command does the same on macOS).
rem start_win.py starts server.py on a free port (from 8931) with the records in data\ and opens the browser.
rem To stop it, press Ctrl+C in this window.
rem It takes in the newest version first (update.bat --auto), then starts again from the updated start.bat.
setlocal
cd /d "%~dp0"
if not defined APP_START_UPDATED if exist "%~dp0update.bat" (
  call "%~dp0update.bat" --auto
  set "APP_START_UPDATED=1"
  call "%~f0" %*
  exit /b
)
rem Python 3.10 or newer: the py launcher first, then python on PATH.
set "PY="
py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul && set "PY=py -3"
if not defined PY python -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul && set "PY=python"
if not defined PY goto nopython
rem Read and write text as UTF-8 whatever the language of Windows is.
set "PYTHONUTF8=1"
%PY% start_win.py %*
if errorlevel 1 pause
exit /b

:nopython
echo Python 3.10 or newer was not found.
echo Install it from https://www.python.org/downloads/ and tick "Add python.exe to PATH",
echo or install Python 3 from the Microsoft Store. Then double-click start.bat again.
pause
exit /b 1
