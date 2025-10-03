class Config:
    SECRET_KEY = "dev-key"
    SOCKETIO_MESSAGE_QUEUE = None
    MIDI_BACKEND = "mido.backends.rtmidi/MidiBackend"  # default; ignored if not available
    MIDI_PORT_NAME = None  # use default input
    # Usar MIDI desde Python (Mido+RtMidi). Para evitar dependencias nativas en Windows,
    # lo desactivamos por defecto y usamos Web MIDI desde el navegador.
    USE_PYTHON_MIDI = False
