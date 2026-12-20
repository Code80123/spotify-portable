@echo off
chcp 65001 >nul
node "%~dp0test-core.js"
if errorlevel 1 (
  echo.
  echo Des tests ont echoue.
) else (
  echo.
  echo Tous les tests sont passes.
)
pause
