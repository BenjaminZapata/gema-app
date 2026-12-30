@echo off
title GemaApp - Cerrando...
chcp 65001 >nul
cd /d "%~dp0"
node scripts\local.mjs cerrar
if errorlevel 1 (
  pause
  exit /b 1
)
timeout /t 3 >nul
