@echo off
cd /d "%~dp0"
node "scripts\refresh-qq-services.js" >> refresh.log 2>&1
exit /b 0
