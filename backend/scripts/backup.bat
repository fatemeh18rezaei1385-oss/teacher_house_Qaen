@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul

set "SCRIPT_DIR=%~dp0"
pushd "%SCRIPT_DIR%..\.." >nul 2>&1
if errorlevel 1 (
  echo [BACKUP] خطا: دسترسی به پوشه اصلی پروژه ناموفق بود.
  exit /b 1
)

rem بارگذاری متغیرهای مجاز از فایل .env بدون چاپ اطلاعات حساس
if exist ".env" (
  for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
    if /i "%%A"=="DATABASE_URL" if not defined DATABASE_URL set "DATABASE_URL=%%B"
    if /i "%%A"=="PGPASSWORD" if not defined PGPASSWORD set "PGPASSWORD=%%B"
    if /i "%%A"=="PGHOST" if not defined PGHOST set "PGHOST=%%B"
    if /i "%%A"=="PGPORT" if not defined PGPORT set "PGPORT=%%B"
    if /i "%%A"=="PGUSER" if not defined PGUSER set "PGUSER=%%B"
    if /i "%%A"=="PGDATABASE" if not defined PGDATABASE set "PGDATABASE=%%B"
  )
)

rem حذف کوتیشن‌های احتمالی اطراف DATABASE_URL
if defined DATABASE_URL set "DATABASE_URL=%DATABASE_URL:"=%"

if not defined PGHOST set "PGHOST=localhost"
if not defined PGPORT set "PGPORT=5432"
if not defined PGUSER set "PGUSER=postgres"
if not defined DB_NAME (
  if defined PGDATABASE (
    set "DB_NAME=%PGDATABASE%"
  ) else (
    set "DB_NAME=teacher_house"
  )
)

where pg_dump >nul 2>&1
if errorlevel 1 (
  echo [BACKUP] خطا: دستور pg_dump یافت نشد. لطفاً ابزارهای PostgreSQL را به PATH اضافه کنید.
  popd >nul 2>&1
  exit /b 1
)

if not exist "backups" (
  mkdir "backups"
  if errorlevel 1 (
    echo [BACKUP] خطا: ساخت پوشه backups ناموفق بود.
    popd >nul 2>&1
    exit /b 1
  )
)

set "TIMESTAMP="
for /f "usebackq delims=" %%T in (`powershell -NoProfile -Command "Get-Date -Format 'yyyy-MM-dd_HH-mm-ss'" 2^>nul`) do set "TIMESTAMP=%%T"
if not defined TIMESTAMP (
  set "TIMESTAMP=%DATE:/=-%_%TIME::=-%"
  set "TIMESTAMP=%TIMESTAMP: =0%"
)

set "BACKUP_FILE=backups\backup_%TIMESTAMP%.dump"

echo [BACKUP] در حال تهیه نسخه پشتیبان از پایگاه داده PostgreSQL...

if defined DATABASE_URL (
  pg_dump -Fc --no-owner --no-privileges -f "%BACKUP_FILE%" "%DATABASE_URL%"
) else (
  if not defined PGPASSWORD (
    echo [BACKUP] خطا: متغیر DATABASE_URL یا PGPASSWORD تنظیم نشده است. لطفاً فایل .env را بررسی کنید.
    popd >nul 2>&1
    exit /b 1
  )
  pg_dump -h "%PGHOST%" -p "%PGPORT%" -U "%PGUSER%" -Fc --no-owner --no-privileges -f "%BACKUP_FILE%" "%DB_NAME%"
)

if errorlevel 1 (
  if exist "%BACKUP_FILE%" del /f /q "%BACKUP_FILE%" >nul 2>&1
  echo [BACKUP] خطا: تهیه نسخه پشتیبان با شکست مواجه شد.
  popd >nul 2>&1
  exit /b 1
)

if not exist "%BACKUP_FILE%" (
  echo [BACKUP] خطا: فایل پشتیبان ایجاد نشد.
  popd >nul 2>&1
  exit /b 1
)

echo [BACKUP] نسخه پشتیبان با موفقیت ذخیره شد: %BACKUP_FILE%
popd >nul 2>&1
exit /b 0
