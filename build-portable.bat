@echo off
cd /d "%~dp0"
echo Installing dependencies - needs Node.js and internet, first time only...
call npm install
if errorlevel 1 goto err
call npm run pack:win
if errorlevel 1 goto err
if exist dist\ExamAdmin rmdir /s /q dist\ExamAdmin
rename dist\ExamAdmin-win32-x64 ExamAdmin
echo.
echo DONE. Portable app is in: dist\ExamAdmin\ExamAdmin.exe
echo Copy the whole ExamAdmin folder to a USB drive.
pause
exit /b 0
:err
echo.
echo BUILD FAILED. Check that Node.js is installed and the internet is connected.
pause
exit /b 1
