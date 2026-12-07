@echo off
title Open EduTrack in Android Studio
echo ===================================================
echo   Opening EduTrack in Android Studio...
echo ===================================================
cd /d "%~dp0"
set PATH=C:\Program Files\nodejs;%PATH%

echo Running: npx cap open android
call npx cap open android

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [NOTE] If Android Studio did not open automatically:
    echo 1. Open Android Studio manually
    echo 2. Click "Open" or "Open Existing Project"
    echo 3. Select this folder:
    echo    %~dp0android
    echo.
)
pause
