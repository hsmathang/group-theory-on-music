import errno
import os
import signal
import sys

import app as app_module
from app import create_app


app = create_app()


def main():
    if app_module.socketio is None:
        raise RuntimeError("SocketIO not initialized")

    host = os.getenv("HOST", "127.0.0.1")
    port = int(os.getenv("PORT", "5000"))
    debug = os.getenv("DEBUG", "1").lower() not in {"0", "false"}
    use_reloader = os.getenv("USE_RELOADER", "0").lower() in {"1", "true"}

    def run_on(target_port: int) -> None:
        app_module.socketio.run(
            app,
            host=host,
            port=target_port,
            debug=debug,
            use_reloader=use_reloader,
        )

    candidates = [port] + list(range(port + 1, port + 11))
    last_err: OSError | None = None
    started = False
    # Trap Ctrl+C / Ctrl+Break for clean shutdown on Windows
    def _stop_handler(signum, frame):
        try:
            print("\n[stop] Signal received, shutting down...")
            if hasattr(app_module, "socketio") and app_module.socketio:
                app_module.socketio.stop()
        finally:
            sys.exit(0)

    try:
        signal.signal(signal.SIGINT, _stop_handler)
    except Exception:
        pass
    if hasattr(signal, "SIGBREAK"):
        try:
            signal.signal(signal.SIGBREAK, _stop_handler)
        except Exception:
            pass

    for idx, candidate in enumerate(candidates):
        try:
            print(
                f"Starting server on http://{host}:{candidate} "
                f"(debug={debug}, reloader={use_reloader})"
            )
            started = True
            run_on(candidate)
            break
        except OSError as err:
            last_err = err
            in_use = (
                getattr(err, "winerror", None) == 10048
                or getattr(err, "errno", None) == errno.EADDRINUSE
            )
            if in_use and idx < len(candidates) - 1:
                print(f"Port {candidate} in use, trying {candidates[idx+1]}...")
                continue
            raise

    if not started and last_err is not None:
        raise last_err


if __name__ == "__main__":
    main()
