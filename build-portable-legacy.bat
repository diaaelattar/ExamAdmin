@echo off
cd /d "%~dp0"
echo Building LEGACY portable (Windows 7/8/8.1 and 32-bit)...
call npm install
if errorlevel 1 goto err
call npm run pack:legacy
if errorlevel 1 goto err
if exist dist-legacy\ExamAdmin rmdir /s /q dist-legacy\ExamAdmin
rename dist-legacy\ExamAdmin-win32-ia32 ExamAdmin
echo.
echo DONE. Run: dist-legacy\ExamAdmin\ExamAdmin.exe  (copy the WHOLE folder)
pause
exit /b 0
:err
echo BUILD FAILED.
pause
exit /b 1
