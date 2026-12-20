@echo off
chcp 65001 >nul
set "SCRIPT=%~dp0AppliquerPersonnalisation.py"
where python >nul 2>nul
if %errorlevel%==0 (
  python "%SCRIPT%"
) else (
  py -3 "%SCRIPT%"
)
echo.
pause
