import threading
import time
from typing import Optional, Any, TYPE_CHECKING

if TYPE_CHECKING:  # pragma: no cover - type checking only
    from flask_socketio import SocketIO  # noqa: F401

try:
    import mido
except Exception as exc:  # pragma: no cover - environment-dependent
    mido = None  # type: ignore


class MidiListener:
    def __init__(self, socketio: Any | None):
        self.socketio = socketio
        self._thread: Optional[threading.Thread] = None
        self._stop = threading.Event()

    def start(self):
        if self._thread and self._thread.is_alive():
            return
        self._thread = threading.Thread(target=self._run, name="MidiListener", daemon=True)
        self._thread.start()

    def stop(self):
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2)

    def _emit(self, event: str, data: dict):
        if self.socketio:
            self.socketio.emit(event, data)

    def _run(self):  # pragma: no cover - integration path
        if mido is None:
            self._simulate()
            return
        try:
            inputs = mido.get_input_names()
            port_name = inputs[0] if inputs else None
            if not port_name:
                self._simulate()
                return
            with mido.open_input(port_name) as port:
                self._emit("midi_status", {"status": "connected", "port": port_name})
                for msg in port:
                    if self._stop.is_set():
                        break
                    if msg.type in ("note_on", "note_off"):
                        self._handle_note(msg)
        except Exception as exc:
            self._emit("midi_status", {"status": "error", "detail": str(exc)})

    def _handle_note(self, msg):  # pragma: no cover - integration path
        try:
            from .theory.transformations import negative_pc, pc_name

            pc = msg.note % 12
            neg = negative_pc(pc, axis_pc=0)  # default axis at C for now
            self._emit(
                "midi_event",
                {
                    "type": msg.type,
                    "velocity": getattr(msg, "velocity", 0),
                    "note": msg.note,
                    "pc": pc,
                    "name": pc_name(pc),
                    "negative_pc": neg,
                    "negative_name": pc_name(neg),
                },
            )
        except Exception as exc:
            self._emit("midi_status", {"status": "error", "detail": str(exc)})

    def _simulate(self):  # pragma: no cover - integration path
        # No MIDI device present; emit a slow test pattern so UI can be checked
        pcs = list(range(12))
        self._emit("midi_status", {"status": "simulated"})
        i = 0
        while not self._stop.is_set() and i < 12:
            pc = pcs[i]
            self._emit(
                "midi_event",
                {
                    "type": "note_on",
                    "velocity": 64,
                    "note": 60 + pc,  # around C4
                    "pc": pc,
                    "name": pc_name(pc),
                    "negative_pc": negative_pc(pc, axis_pc=0),
                    "negative_name": pc_name(negative_pc(pc, axis_pc=0)),
                },
            )
            i += 1
            time.sleep(0.5)
