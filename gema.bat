@echo off
title GemaApp - Actualizar e iniciar (sin Docker)
chcp 65001 >nul
cd /d "%~dp0"

:: Todo en un solo bloque: git puede reemplazar este archivo mientras se ejecuta.
(
  where node >nul 2>&1 || (echo ERROR: falta Node.js. Instalalo desde https://nodejs.org ^(version LTS^). & pause & exit /b 1)
  git switch master && git pull --ff-only origin master || (echo ERROR: no se pudo bajar la ultima version. No se cambio nada. & pause & exit /b 1)
  node scripts\local.mjs actualizar || (pause & exit /b 1)
  start "" http://localhost:3000
  pause
  exit /b 0
)
