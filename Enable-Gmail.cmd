@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  where py >nul 2>nul
  if errorlevel 1 (python -m venv .venv) else (py -3 -m venv .venv)
)
if not exist ".venv\Scripts\python.exe" goto failed
".venv\Scripts\python.exe" -m pip install -r requirements-gmail.txt || goto failed
if not exist "%USERPROFILE%\.applydesk" mkdir "%USERPROFILE%\.applydesk"
echo Save your Google Desktop OAuth credentials as "%USERPROFILE%\.applydesk\google-desktop.json"
echo Restart Start-Windows.cmd and choose Automation, then Connect Gmail.
pause
exit /b 0
:failed
echo Unable to install Gmail support. Check Python 3.10+ and network access.
pause
exit /b 1

