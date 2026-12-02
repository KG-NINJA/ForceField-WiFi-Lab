@echo off
setlocal
pushd "%~dp0"
if not exist node_modules\ws\package.json (
  call npm ci
  if errorlevel 1 goto failed
)
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue) {exit 1};exit 0"
if not errorlevel 1 start "ForceField server" node server.js
powershell -NoProfile -Command "for ($i=0;$i -lt 12;$i++) {try {if ((Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 http://127.0.0.1:8080/health).Content -eq 'forcefield-wifi-lab-v2') {exit 0}} catch {}; Start-Sleep -Milliseconds 500}; exit 1"
if errorlevel 1 goto failed
start "" "http://127.0.0.1:8080"
powershell -NoProfile -ExecutionPolicy Bypass -File ".\powershell-sensor.ps1"
if errorlevel 1 goto failed
popd
exit /b 0
:failed
echo Check Node.js, port 8080 and the Wi-Fi gateway. See README.md.
pause
popd
exit /b 1
