@echo off
title LumiVerse Launcher
cd /d "%~dp0"
set "ELECTRON_RUN_AS_NODE="

if not exist "node_modules\electron\dist\electron.exe" (
  echo Installing Node dependencies...
  call npm install
)

if not exist "native\media-bridge\bin\Release\net10.0-windows10.0.19041.0\MediaBridge.exe" (
  echo Building Windows 11 GSMTC Media Bridge...
  call npm run build:bridge
)

echo Starting LumiVerse...
start "" "node_modules\electron\dist\electron.exe" .
