@echo off
title EduTrack - Android Project Compiler & Sync
echo ========================================================
echo    EduTrack - Android Studio Compilation Setup
echo ========================================================
cd /d "%~dp0"
set PATH=C:\Program Files\nodejs;%PATH%

echo [1/3] Building production assets (TypeScript + Vite)...
call npm run build
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Build failed. Check errors above.
    pause
    exit /b %ERRORLEVEL%
)

echo [2/3] Synchronizing assets and plugins with Android Studio project...
call npx cap sync android
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Capacitor sync failed.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo ========================================================
echo [3/3] SUCCESS! The Android project is 100%% prepared.
echo ========================================================
echo.
echo Project Folder to open in Android Studio:
echo    %~dp0android
echo.
echo In Android Studio:
echo   1. Click "File" ^> "Open..." and select:
echo      %~dp0android
echo   2. Wait for Gradle sync to complete.
echo   3. Click "Build" ^> "Build Bundle(s) / APK(s)" ^> "Build APK(s)"
echo   4. Your APK will be at:
echo      android\app\build\outputs\apk\debug\app-debug.apk
echo.
pause
