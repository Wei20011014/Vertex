@echo off
setlocal
for %%P in (py.exe) do if not "%%~$PATH:P"=="" (
  "%%~$PATH:P" -3 -I -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>nul
  if not errorlevel 1 (
    "%%~$PATH:P" -3 -I "%~dp0runtime\bridge.py"
    if not errorlevel 1 exit /b 0
    goto offline
  )
)
for %%P in (python.exe) do if not "%%~$PATH:P"=="" (
  "%%~$PATH:P" -I -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>nul
  if not errorlevel 1 (
    "%%~$PATH:P" -I "%~dp0runtime\bridge.py"
    if not errorlevel 1 exit /b 0
    goto offline
  )
)
:offline
start "" "%~dp0Vertex.html"
endlocal
