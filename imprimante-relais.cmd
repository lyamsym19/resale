@echo off
title Relais d'impression ReSale
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js n'est pas installe : https://nodejs.org & pause & exit /b 1)
node print-bridge.js
pause
