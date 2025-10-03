@echo off
setlocal
set "ROOT=%~dp0"
pushd "%ROOT%"

if not exist ".venv\Scripts\python.exe" (
  echo [!] No existe el entorno .venv.
  echo     Ejecuta primero: env_setup.bat
  popd & exit /b 1
)

call ".venv\Scripts\activate.bat"
set HOST=127.0.0.1
set PORT=5000
set DEBUG=1
set USE_RELOADER=0
start "Abrir navegador" http://%HOST%:%PORT%/
python run.py

popd
exit /b 0

