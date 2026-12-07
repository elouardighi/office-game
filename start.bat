@echo off
title Northwind Office server
cd /d "%~dp0"

echo Starting Northwind Office...
echo.

rem open the browser a couple of seconds after the server comes up
start "" cmd /c "timeout /t 2 >nul & start "" http://127.0.0.1:8123/"

node server/server.js
if errorlevel 1 (
  echo.
  echo Could not start the server.
  echo Make sure Node.js is installed: https://nodejs.org
  echo.
  pause
)
