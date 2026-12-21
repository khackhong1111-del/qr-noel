@echo off
chcp 65001 >nul
title Cai dat du an QR Code Noel cho PC-MAIN

set "PROJECT_DIR=%~dp0"
if "%PROJECT_DIR:~-1%"=="\" set "PROJECT_DIR=%PROJECT_DIR:~0,-1%"
cd /d "%PROJECT_DIR%"
if errorlevel 1 (
    echo [LOI] Khong truy cap duoc thu muc du an: "%PROJECT_DIR%"
    pause
    exit /b 1
)

echo ================================================================
echo   CAI DAT DU AN QR CODE NOEL (CAY QR 4 MUA + /noel + /admin)
echo   Thu muc: "%PROJECT_DIR%"
echo ================================================================
echo.

echo [1/5] Kiem tra Node.js va npm...
where node >nul 2>&1
if errorlevel 1 (
    echo [LOI] Chua cai Node.js tren may nay.
    echo Vui long cai Node.js LTS tai: https://nodejs.org
    echo Sau khi cai xong, mo lai Setup-PC-MAIN.bat.
    pause
    exit /b 1
)
node -v
call npm.cmd -v
if errorlevel 1 (
    echo [LOI] Khong goi duoc npm.cmd. Hay kiem tra lai ban cai Node.js.
    pause
    exit /b 1
)
echo.

echo [2/5] Kiem tra cau hinh .env.local...
if exist ".env.local" (
    echo [OK] Da co file .env.local - ket noi Supabase local san sang.
) else (
    echo [THONG TIN] Chua co file .env.local (thuong gap khi git clone moi).
    echo   - Du an van chay day du voi 8 anh + loi chuc mac dinh.
    echo   - Neu muon ket noi Supabase o local, sao chep .env.example thanh .env.local
    echo     va dien VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY.
)
echo.

echo [3/5] Kiem tra thu vien node_modules...
if exist "node_modules" (
    echo [OK] Da co node_modules.
) else (
    echo Dang cai dat thu vien bang npm ci...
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
echo.

echo [4/5] Kiem tra build san xuat (tsc --noEmit ^&^& vite build)...
call npm.cmd run build
if errorlevel 1 (
    echo [LOI] Build that bai. Vui long xem log phia tren.
    pause
    exit /b 1
)
echo [OK] Build thanh cong.
echo.

echo [5/5] Tao shortcut Mo-Cay-QR-4-Mua tren Desktop...
set "TARGET_BAT=%PROJECT_DIR%\Mo-Cay-QR-4-Mua.bat"
set "SHORTCUT_PATH=%USERPROFILE%\Desktop\Mo-Cay-QR-4-Mua.lnk"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut($env:SHORTCUT_PATH); $sc.TargetPath = $env:TARGET_BAT; $sc.WorkingDirectory = $env:PROJECT_DIR; $sc.IconLocation = 'shell32.dll,220'; $sc.Description = 'Mo may chu Cay Voxel QR 4 Mua + Noel.js'; $sc.Save()"
if errorlevel 1 (
    echo [CANH BAO] Khong tao duoc shortcut Desktop, ban van co the chay Mo-Cay-QR-4-Mua.bat truc tiep.
) else (
    echo [OK] Da tao shortcut: "%SHORTCUT_PATH%"
)
echo.

echo ================================================================
echo   HOAN TAT! CAC DUONG DAN SU DUNG:
echo   - Local Trang chu (/):    http://localhost:5173/
echo   - Local Noel (#/noel):    http://localhost:5173/#/noel
echo   - Local Admin (#/admin):  http://localhost:5173/#/admin
echo   - Online Trang chu:       https://khackhong1111-del.github.io/qr-noel/
echo   - Online Noel:            https://khackhong1111-del.github.io/qr-noel/#/noel
echo   - Online Admin:           https://khackhong1111-del.github.io/qr-noel/#/admin
echo ================================================================
echo.
choice /C YN /M "Khoi dong sever ngay bay gio?"
if errorlevel 2 exit /b 0
call "%PROJECT_DIR%\Mo-Cay-QR-4-Mua.bat"
exit /b 0
