@echo off
rem Flowera Entwicklungsumgebung (Windows).
rem Verwendet eine portable Node.js Version im Projektordner (.tools), falls kein Node.js 24 installiert ist.
rem   flowera            Installation (falls noetig) und Start (wie "flowera dev")
rem   flowera <befehl>   beliebiger pnpm Befehl, z. B. "flowera test" oder "flowera lint"
setlocal EnableExtensions
set "ROOT=%~dp0"
set "TOOLS=%ROOT%.tools"
set "NODE_VERSION=v24.23.0"
set "PNPM_VERSION=11.29.0"

rem Node.js: portable Version im Projekt, sonst installiertes Node.js 24, sonst Download
set "NODEV=none"
for /f "delims=" %%v in ('node -v 2^>nul') do set "NODEV=%%v"
if exist "%TOOLS%\node\node.exe" goto use_portable_node
if "%NODEV:~0,4%"=="v24." goto node_ready
call :install_node || exit /b 1
:use_portable_node
set "PATH=%TOOLS%\node;%PATH%"
:node_ready

if not exist "%TOOLS%\pnpm-pkg\node_modules\.bin\pnpm.cmd" (
  echo [setup] Installiere pnpm %PNPM_VERSION% in .tools
  call npm install --prefix "%TOOLS%\pnpm-pkg" pnpm@%PNPM_VERSION% --no-fund --no-audit --cache "%TOOLS%\npm-cache" >nul || exit /b 1
)
set "PATH=%TOOLS%\pnpm-pkg\node_modules\.bin;%PATH%"
rem Paket-Cache und Status bleiben im Projektordner
set "pnpm_config_store_dir=%TOOLS%\pnpm-store"
set "pnpm_config_cache_dir=%TOOLS%\pnpm-cache"
set "pnpm_config_state_dir=%TOOLS%\pnpm-state"
set "npm_config_cache=%TOOLS%\npm-cache"
set "NEXT_TELEMETRY_DISABLED=1"
set "CHECKPOINT_DISABLE=1"

if not exist "%ROOT%node_modules\.pnpm" (
  echo [setup] Installiere Abhaengigkeiten
  call pnpm install --frozen-lockfile || exit /b 1
)

if "%~1"=="" (
  call pnpm dev
) else (
  call pnpm %*
)
exit /b %ERRORLEVEL%

:install_node
echo [setup] Lade Node.js %NODE_VERSION% (portabel, nur in .tools)
if not exist "%TOOLS%" mkdir "%TOOLS%"
set "ZIP=node-%NODE_VERSION%-win-x64.zip"
curl.exe -fsSL -o "%TOOLS%\%ZIP%" "https://nodejs.org/dist/%NODE_VERSION%/%ZIP%" || exit /b 1
curl.exe -fsSL -o "%TOOLS%\SHASUMS256.txt" "https://nodejs.org/dist/%NODE_VERSION%/SHASUMS256.txt" || exit /b 1
set "EXPECTED="
for /f "tokens=1" %%h in ('findstr /c:" %ZIP%" "%TOOLS%\SHASUMS256.txt"') do set "EXPECTED=%%h"
set "ACTUAL="
for /f "skip=1 tokens=* delims=" %%h in ('certutil -hashfile "%TOOLS%\%ZIP%" SHA256') do if not defined ACTUAL set "ACTUAL=%%h"
set "ACTUAL=%ACTUAL: =%"
if /i not "%ACTUAL%"=="%EXPECTED%" (
  echo [setup] FEHLER: Pruefsumme von Node.js stimmt nicht. Abbruch.
  del "%TOOLS%\%ZIP%"
  exit /b 1
)
tar.exe -xf "%TOOLS%\%ZIP%" -C "%TOOLS%" || exit /b 1
move "%TOOLS%\node-%NODE_VERSION%-win-x64" "%TOOLS%\node" >nul
del "%TOOLS%\%ZIP%" "%TOOLS%\SHASUMS256.txt"
echo [setup] Node.js %NODE_VERSION% verifiziert und installiert
exit /b 0
