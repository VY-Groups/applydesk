@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" start.py
) else (
  where py >nul 2>nul
  if errorlevel 1 (python start.py) else (py -3 start.py)
)
if errorlevel 1 pause

