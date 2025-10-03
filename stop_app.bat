@echo off
setlocal
REM Intenta detener la app cerrando el proceso Python que ejecuta run.py en el puerto por defecto
set PORT=%1
if "%PORT%"=="" set PORT=5000

echo [*] Buscando proceso escuchando en puerto %PORT%...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr LISTENING ^| findstr :%PORT%') do set PID=%%a

if not defined PID (
  echo [!] No se encontro proceso en puerto %PORT%. Probando puertos siguientes...
  for %%p in (5000 5001 5002 5003 5004 5005 5006 5007 5008 5009 5010) do (
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr LISTENING ^| findstr :%%p') do set PID=%%a
    if defined PID (
      set PORT=%%p
      goto :KILL
    )
  )
  echo [!] No hay servidores escuchando en puertos conocidos.
  exit /b 1
)

:KILL
echo [*] Matando PID %PID% en puerto %PORT% ...
taskkill /F /PID %PID%
exit /b 0

