@echo off
setlocal enabledelayedexpansion
set "ROOT=%~dp0"
pushd "%ROOT%"

where git >NUL 2>&1 || (echo [!] Git no esta instalado o no esta en PATH & popd & exit /b 1)

if not exist .git (
  echo [*] Inicializando repositorio Git...
  git init || (echo [!] Error al inicializar git & popd & exit /b 1)
)

git add -A
git commit -m "Initial scaffold: Flask+SocketIO, Web MIDI/Audio UI, chord polygons" 2>NUL

for /f "tokens=* usebackq" %%r in (`git remote`) do set HAVE_REMOTE=1
if not defined HAVE_REMOTE (
  echo.
  echo No hay remoto configurado. Ingresa la URL del repositorio (HTTPS), por ejemplo:
  echo   https://github.com/USUARIO/NOMBRE-REPO.git
  set /p REMOTE_URL=Remote URL: 
  if not defined REMOTE_URL (
    echo [!] No se ingreso URL remota. Abortando.
    popd & exit /b 1
  )
  git remote add origin "%REMOTE_URL%" || (echo [!] Error al agregar remoto & popd & exit /b 1)
)

git branch -M main >NUL 2>&1
git push -u origin main
if errorlevel 1 (
  echo.
  echo [!] No se pudo hacer push. Verifica:
  echo     - Que el repo remoto exista y tengas permisos.
  echo     - Que tus credenciales de GitHub esten configuradas (Git Credential Manager).
  echo     - O intenta: git push -u origin main
  popd & exit /b 1
)

echo [*] Publicacion completada.
popd
exit /b 0

