@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if not exist "node_modules\.bin\vite.cmd" (
    call pnpm install --frozen-lockfile
    if errorlevel 1 goto failed
)
call npm run dev -- --open
if errorlevel 1 goto failed
exit /b 0

:failed
echo Could not start Codebase Explorer. Check Node.js and pnpm are installed.
pause
exit /b 1
