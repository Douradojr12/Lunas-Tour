@echo off
chcp 65001 >nul
title D^&D Black - Loja
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  O Node.js nao esta instalado.
  echo  Vou abrir o site oficial: baixe a versao "LTS", instale e depois
  echo  clique de novo neste arquivo INICIAR-WINDOWS.bat
  echo.
  start https://nodejs.org/pt
  pause
  exit /b
)
echo.
echo  Iniciando a D^&D Black...
echo  Loja:   http://localhost:3000
echo  Painel: http://localhost:3000/admin
echo.
echo  Deixe esta janela aberta enquanto usa o site. Para desligar, feche-a.
echo.
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000/admin"
node server.js
pause
