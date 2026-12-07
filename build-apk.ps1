# One-command script to build Android project and sync assets with Capacitor
$env:PATH = "C:\Program Files\nodejs;" + $env:PATH
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

Write-Host "Building web distribution assets..." -ForegroundColor Cyan
npm run build

Write-Host "Syncing with Capacitor Android..." -ForegroundColor Cyan
if (-not (Test-Path "android")) {
    npx cap add android
}
npx cap sync

Write-Host "Opening Android project in Android Studio (if installed)..." -ForegroundColor Green
npx cap open android
