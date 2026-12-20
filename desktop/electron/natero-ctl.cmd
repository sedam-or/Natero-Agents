@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
if defined NATERO_NODE_BIN (
  "%NATERO_NODE_BIN%" "%SCRIPT_DIR%natero-ctl.cjs" %*
  exit /b %ERRORLEVEL%
)
where node >nul 2>nul
if %ERRORLEVEL%==0 (
  node "%SCRIPT_DIR%natero-ctl.cjs" %*
  exit /b %ERRORLEVEL%
)
echo Error: Node.js runtime not found for natero-ctl.cmd (set NATERO_NODE_BIN). 1>&2
exit /b 1
