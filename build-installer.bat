@echo off
setlocal
cd /d "%~dp0"
title Swale Weather Desk - building installer
if not exist package.json (
  echo package.json not found. Extract the WHOLE zip first, then run this from the extracted folder.
  pause & exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install the LTS version from https://nodejs.org , restart this window, then try again.
  pause & exit /b 1
)
for /f %%v in ('node -v') do echo Using Node %%v
echo %CD% | findstr /i "OneDrive" >nul && echo WARNING: this folder is inside OneDrive, which can make the build very slow or stall. Consider moving it to C:\Swale Weather Desk
echo.
set NPMFLAGS=--no-audit --no-fund --foreground-scripts --fetch-retries=5 --fetch-timeout=120000 --loglevel=http

echo [1/2] Downloading build tools (Electron is ~100 MB). First run takes 3-10 minutes.
echo       Lines scrolling below mean it is working - please wait...
call npm install %NPMFLAGS%
if errorlevel 1 goto :err

echo.
echo [2/2] Building the Windows installer...
call npm run dist
if errorlevel 1 goto :err
goto :ok

:err
echo.
echo ===== Build failed =====
choice /m "Retry using an alternative download mirror"
if errorlevel 2 goto :end
set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
set ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/
call npm install %NPMFLAGS% && call npm run dist && goto :ok
echo Still failing. Copy the red error text above and send it to me.
goto :end

:ok
echo.
echo Done! Your installer is in the "dist" folder: Swale Weather Desk Setup 1.4.1.exe
start "" "%CD%\dist"
:end
pause
