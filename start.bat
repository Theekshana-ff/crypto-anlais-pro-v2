@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 20+ from nodejs.org & pause & exit /b 1)
if not exist node_modules\@langchain\core (echo Installing LangChain, one time... & call npm install --no-audit --no-fund)
echo Open http://localhost:3000 in your browser
node server.js
pause
