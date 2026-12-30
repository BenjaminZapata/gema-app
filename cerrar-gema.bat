@echo off
title GemaApp - Cerrando...
chcp 65001 >nul
cd /d "%~dp0"
node scripts\local.mjs detener
if errorlevel 1 pause
timeout /t 3 >nul
