@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 18+ from nodejs.org & pause & exit /b 1)
echo Open http://localhost:3000 in your browser
node server.js
pause
