# Arquitectura General (resumen)

Este documento resume, a partir del informe, la arquitectura propuesta y cómo este repo ya la implementa en forma mínima.

- Backend Python con Flask para rutas básicas y Flask-SocketIO para tiempo real.
- Lectura MIDI con `Mido` + backend `python-rtmidi`.
- Transformaciones musicales implementadas en `app/theory/transformations.py` (Tn, In, reflexión / armonía negativa genérica `p' = 2a - p (mod 12)`).
- Frontend HTML/JS simple, que recibe eventos por Socket.IO y actualiza UI (teclado mini, placeholder de círculo de quintas).
- Sin base de datos; app local, pensando en escalabilidad futura.

Decisiones:
- SocketIO: se expone vía `socketio.emit` desde el backend. Con `python run.py` se usa el servidor integrado de Flask-SocketIO (eventlet), lo que habilita WebSockets reales; con `flask run` puede utilizar long-polling, aceptable para desarrollo rápido.
- MIDI: si no se detecta dispositivo, se activa simulación para facilitar pruebas de UI.

Siguientes pasos sugeridos:
- Añadir selector de puerto MIDI y reintento automático.
- Permitir configurar el eje de reflexión (según tonalidad) desde la UI, propagado al backend.
- Añadir visualización de círculo de quintas interactiva (D3.js) y Tonnetz.
- Detectar acordes y escalas; emitir tanto notas como estructuras reconocidas.
- Tests adicionales en `tests/` (más casos de transformaciones y validación con `music21`).

