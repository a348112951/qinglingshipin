@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
title 影视仓空壳 - 一键打包

echo ============================================
echo    影视仓空壳 APK 一键打包
echo ============================================
echo.

cd /d "%~dp0"
set "ROOT=%~dp0"
set "ANDROID_DIR=%ROOT%android"

if not exist "%ANDROID_DIR%\gradlew.bat" (
  echo [错误] 未找到 android\gradlew.bat，工程不完整。
  pause & exit /b 1
)
cd /d "%ANDROID_DIR%"

REM ===== 1. 查找 JDK（优先 Android Studio 自带 jbr）=====
set "JAVA_HOME="
for %%J in (
  "%LOCALAPPDATA%\Programs\Android Studio\jbr"
  "C:\Program Files\Android\Android Studio\jbr"
  "C:\Program Files\Android\Android Studio1\jbr"
  "C:\Program Files\Android\Android Studio2\jbr"
  "%ProgramFiles%\Android\Android Studio\jbr"
) do (
  if not defined JAVA_HOME if exist "%%~J\bin\javac.exe" set "JAVA_HOME=%%~J"
)
if not defined JAVA_HOME if exist "%JAVA_HOME%\bin\javac.exe" goto :jdk_ok
if not defined JAVA_HOME (
  for /f "delims=" %%i in ('where javac 2^>nul') do (
    set "JH=%%~dpi"
    set "JAVA_HOME=!JH!.."
    goto :jdk_ok
  )
)
:jdk_ok
if not defined JAVA_HOME (
  echo [错误] 未找到 JDK。请先安装 Android Studio（自带 JDK）。
  echo        下载：https://developer.android.com/studio
  pause & exit /b 1
)
set "PATH=%JAVA_HOME%\bin;%PATH%"
echo [OK] JDK : %JAVA_HOME%

REM ===== 2. 查找 Android SDK，写入 local.properties =====
set "SDK_DIR="
if exist "%ANDROID_DIR%\local.properties" (
  for /f "tokens=2 delims==" %%a in ('findstr /b "sdk.dir" "%ANDROID_DIR%\local.properties"') do set "SDK_DIR=%%a"
)
if not defined SDK_DIR if defined ANDROID_HOME set "SDK_DIR=%ANDROID_HOME%"
if not defined SDK_DIR if defined ANDROID_SDK_ROOT set "SDK_DIR=%ANDROID_SDK_ROOT%"
if not defined SDK_DIR if exist "%LOCALAPPDATA%\Android\Sdk" set "SDK_DIR=%LOCALAPPDATA%\Android\Sdk"
if not defined SDK_DIR if exist "C:\Android\Sdk" set "SDK_DIR=C:\Android\Sdk"
if not defined SDK_DIR (
  echo [错误] 未找到 Android SDK。请打开 Android Studio - SDK Manager，
  echo        安装 Android SDK Platform 34 与 Android SDK Build-Tools 34。
  pause & exit /b 1
)
> "%ANDROID_DIR%\local.properties" echo sdk.dir=%SDK_DIR%
echo [OK] SDK : %SDK_DIR%

REM ===== 3. 执行打包 =====
echo.
echo [开始] gradlew assembleDebug（首次构建会下载依赖，请耐心等待）...
echo.
call "%ANDROID_DIR%\gradlew.bat" assembleDebug --no-daemon
if errorlevel 1 (
  echo.
  echo [失败] 构建出错，请查看上方 Gradle 日志。
  pause & exit /b 1
)

REM ===== 4. 复制产物到项目根目录，带时间戳 =====
set "SRC=%ANDROID_DIR%\app\build\outputs\apk\debug\app-debug.apk"
if not exist "%SRC%" (
  echo [警告] 未找到产物：%SRC%
  pause & exit /b 1
)
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd_HHmmss"') do set "STAMP=%%i"
set "OUT_APK=%ROOT%yingshicang_%STAMP%.apk"
copy /y "%SRC%" "%OUT_APK%" >nul

echo.
echo ============================================
echo   [成功] APK 已生成！
echo   路径：%OUT_APK%
echo ============================================
echo.
explorer /select,"%OUT_APK%"
pause
exit /b 0
