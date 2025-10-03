from flask import Flask

try:  # permitir que tests que solo importan submódulos funcionen sin instalar SocketIO
    from flask_socketio import SocketIO  # type: ignore
except ModuleNotFoundError:  # pragma: no cover - fallback para entornos mínimos
    SocketIO = None  # type: ignore


socketio = None


def create_app() -> Flask:
    app = Flask(__name__)
    app.config.from_object("app.config.Config")

    global socketio
    if SocketIO is None:
        raise RuntimeError("flask_socketio is required. Install with `pip install Flask-SocketIO`. ")
    if socketio is None:
        socketio = SocketIO(cors_allowed_origins="*")

    socketio.init_app(app, cors_allowed_origins="*")

    # Register routes
    from .routes import bp as main_bp

    app.register_blueprint(main_bp)

    # Initialize MIDI listener lazily on first request to avoid blocking import time
    @app.before_first_request
    def _start_midi_listener():
        # Solo iniciamos MIDI en Python si está habilitado. Por defecto usaremos Web MIDI en el navegador.
        if app.config.get("USE_PYTHON_MIDI"):
            try:
                from .midi import MidiListener

                listener = MidiListener(socketio)
                listener.start()
            except Exception as exc:
                app.logger.warning("MIDI listener not started: %s", exc)
        else:
            app.logger.info("Web MIDI en navegador habilitado; sin lector MIDI Python.")

    return app
