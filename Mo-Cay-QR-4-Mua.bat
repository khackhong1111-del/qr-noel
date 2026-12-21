@echo off
chcp 65001 >nul
title Cay Voxel QR 4 Mua - LAN Server

set "PROJECT_DIR=%~dp0"
if "%PROJECT_DIR:~-1%"=="\" set "PROJECT_DIR=%PROJECT_DIR:~0,-1%"
cd /d "%PROJECT_DIR%"
if errorlevel 1 (
    echo [LOI] Khong tim thay thu muc du an: "%PROJECT_DIR%"
    pause
    exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
    echo [LOI] Chua cai Node.js tren may nay.
    echo Tai Node.js LTS tai: https://nodejs.org
    pause
    exit /b 1
)

netstat -ano | findstr ":5173 " | findstr "LISTENING" >nul
if not errorlevel 1 goto :already_running

if not exist "node_modules" (
    echo Chua co node_modules - Dang cai dat thu vien...
    call npm.cmd ci
    if errorlevel 1 (
        echo npm ci that bai, thu lai voi npm install...
        call npm.cmd install
        if errorlevel 1 (
            echo [LOI] Cai dat thu vien that bai.
            pause
            exit /b 1
        )
    )
)

call :show_urls
echo Giu cua so nay mo khi xem tren iPhone/iPad. Nhan Ctrl+C de dung sever.
echo.
call npm.cmd run --silent dev -- --host --port 5173 --open
if errorlevel 1 (
    echo [LOI] Khong the khoi dong may chu Vite.
    pause
    exit /b 1
)
exit /b 0

:already_running
call :show_urls
echo May chu dang chay san! Dang mo trinh duyet tren may...
start "" "http://localhost:5173/"
echo Nhan phim bat ky de dong cua so nay. May chu van tiep tuc chay.
pause >nul
exit /b 0

:show_urls
node "scripts\print-lan-qr.mjs" 5173
if errorlevel 1 (
    echo   May tinh: http://localhost:5173/
    echo   [CANH BAO] Khong chay duoc scripts\print-lan-qr.mjs.
    echo.
)
exit /b 0
