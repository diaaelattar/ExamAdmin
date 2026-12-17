@echo off
cd /d "%~dp0"
echo Building LEGACY installer (Windows 7/8/8.1 and 32-bit)...
call npm install
if errorlevel 1 goto err
call npm run dist:legacy
if errorlevel 1 goto err
echo.
echo DONE. Installer is in: release-legacy\ExamAdmin-Setup-1.0.0.exe
pause
exit /b 0
:err
echo BUILD FAILED.
pause
exit /b 1
