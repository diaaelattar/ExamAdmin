@echo off
cd /d "%~dp0"
echo Building installer - needs Node.js and internet, first time only...
call npm install
if errorlevel 1 goto err
call npm run dist:win
if errorlevel 1 goto err
echo.
echo DONE. Installer is in: release\ExamAdmin-Setup-1.0.0.exe
pause
exit /b 0
:err
echo.
echo BUILD FAILED. Check that Node.js is installed and the internet is connected.
pause
exit /b 1
