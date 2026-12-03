@echo off
chcp 65001 >nul
title Guerra de Times - Live TikTok
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Instalando o Node.js... aceite a permissao se o Windows pedir.
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  set "PATH=%PATH%;C:\Program Files\nodejs"
)
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Nao consegui instalar o Node.js sozinho.
  echo Baixe e instale em https://nodejs.org e depois abra este arquivo de novo.
  start https://nodejs.org
  pause
  exit /b
)

if not exist node_modules (
  echo Instalando o jogo, aguarde...
  call npm install
)

echo.
set /p USUARIO=Digite seu usuario do TikTok (sem o @) ou aperte ENTER para so testar: 
if "%USUARIO%"=="" (set "URL=http://localhost:8080/?demo") else (set "URL=http://localhost:8080")
rem Abre o jogo numa janela propria, em pe (9:16), pronta para "Captura de janela" no LIVE Studio
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 3; try { Start-Process msedge -ArgumentList '--app=%URL%','--window-size=608,1080' -ErrorAction Stop } catch { Start-Process '%URL%' }"
echo.
echo Deixe esta janela ABERTA durante a live. Para parar, feche a janela.
node server.mjs %USUARIO%
pause
