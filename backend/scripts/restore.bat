@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul

set "SCRIPT_DIR=%~dp0"
pushd "%SCRIPT_DIR%..\.." >nul 2>&1
if errorlevel 1 (
  echo [RESTORE] خطا: دسترسی به پوشه اصلی پروژه ناموفق بود.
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

where pg_restore >nul 2>&1
if errorlevel 1 (
  echo [RESTORE] خطا: دستور pg_restore یافت نشد. لطفاً ابزارهای PostgreSQL را به PATH اضافه کنید.
  popd >nul 2>&1
  exit /b 1
)

if not exist "backups" (
  echo [RESTORE] خطا: پوشه backups یافت نشد.
  popd >nul 2>&1
  exit /b 1
)

set "LATEST_BACKUP="
for /f "delims=" %%F in ('dir /b /a-d /o-d "backups\*.dump" 2^>nul') do (
  if not defined LATEST_BACKUP set "LATEST_BACKUP=backups\%%F"
)

if not defined LATEST_BACKUP (
  echo [RESTORE] خطا: هیچ فایل بکاپ (.dump) در پوشه backups یافت نشد.
  popd >nul 2>&1
  exit /b 1
)

echo [RESTORE] آخرین فایل پشتیبان شناسایی شد: %LATEST_BACKUP%
echo [RESTORE] هشدار: بازیابی باعث جایگزینی جداول فعلی پایگاه داده "%DB_NAME%" می‌شود.
set /p "CONFIRM=آیا از ادامه عملیات اطمینان دارید؟ (YES برای تأیید): "
if /i not "%CONFIRM%"=="YES" (
  echo [RESTORE] عملیات بازیابی توسط کاربر لغو شد.
  popd >nul 2>&1
  exit /b 0
)

echo [RESTORE] در حال بازیابی پایگاه داده...

if defined DATABASE_URL (
  pg_restore --clean --if-exists --no-owner --no-privileges -d "%DATABASE_URL%" "%LATEST_BACKUP%"
) else (
  if not defined PGPASSWORD (
    echo [RESTORE] خطا: متغیر DATABASE_URL یا PGPASSWORD تنظیم نشده است. لطفاً فایل .env را بررسی کنید.
    popd >nul 2>&1
    exit /b 1
  )
  pg_restore -h "%PGHOST%" -p "%PGPORT%" -U "%PGUSER%" -d "%DB_NAME%" --clean --if-exists --no-owner --no-privileges "%LATEST_BACKUP%"
)

if errorlevel 1 (
  echo [RESTORE] خطا: بازیابی پایگاه داده با شکست مواجه شد.
  popd >nul 2>&1
  exit /b 1
)

echo [RESTORE] بازیابی پایگاه داده از فایل %LATEST_BACKUP% با موفقیت انجام شد.
popd >nul 2>&1
exit /b 0
