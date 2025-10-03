@echo off
setlocal enabledelayedexpansion
set "ROOT=%~dp0"
pushd "%ROOT%"

echo [*] Directorio del proyecto: %CD%
where python >NUL 2>&1
if errorlevel 1 (
  echo [!] Python no encontrado en PATH. Instala Python 3.x y vuelve a intentar.
  popd & exit /b 1
)

if not exist ".venv" (
  echo [*] Creando entorno virtual .venv ...
  python -m venv .venv || (echo [!] Error creando venv & popd & exit /b 1)
)

call ".venv\Scripts\activate.bat"
python -m pip install --upgrade pip
pip install -r requirements.txt || (echo [!] Error instalando requirements & popd & exit /b 1)
if exist requirements-dev.txt (
  echo [*] Instalando herramientas de desarrollo (opcional)...
  pip install -r requirements-dev.txt >NUL 2>&1
)
echo [*] Entorno listo. Para activarlo: call ".venv\Scripts\activate.bat"

popd
exit /b 0

