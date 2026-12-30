@echo off
title GemaApp - Abriendo...
chcp 65001 >nul
cd /d "%~dp0"
echo Abriendo GemaApp, espera unos segundos...
node scripts\local.mjs iniciar
if errorlevel 1 (
  pause
  exit /b 1
)
start "" http://localhost:3000
