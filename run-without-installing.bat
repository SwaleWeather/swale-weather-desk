@echo off
cd /d "%~dp0"
call npm install --no-audit --no-fund --foreground-scripts --loglevel=http && npm start
pause
