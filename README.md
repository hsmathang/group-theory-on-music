# Exploracion de Simetrias Musicales (Armonia Negativa)

Repositorio inicial para la app descrita en el informe "Informe_ Aplicacion para Exploracion de Simetrias Musicales (Armonia Negativa y mas).pdf".

## Objetivo

Explorar simetrias musicales en tiempo real con entrada MIDI: armonia negativa, transformaciones Tn/In, visualizacion de teclado y poligonos en el circulo cromatico.

## Stack

- Backend: Flask + Flask-SocketIO.
- MIDI en navegador: Web MIDI API (Chrome/Edge) con selector de puerto.
- Audio opcional: Web Audio (sintetizador sinusoidal integrado).
- Frontend: HTML + CSS + JS (Canvas 2D para el circulo, SVG para el teclado).

## Instalacion rapida

```bash
python -m venv .venv
.venv\Scripts\activate       # PowerShell en Windows
pip install -r requirements.txt
```

Para herramientas de desarrollo (pytest, black, flake8):

```bash
pip install -r requirements-dev.txt
```

## Ejecucion

```bash
python run.py
```

Por defecto escucha en `http://127.0.0.1:5000`. Si el puerto esta ocupado, el servidor intentara los siguientes puertos disponibles.

## Uso en el navegador

1. Abre la URL en Chrome o Edge (Web MIDI habilitado en contexto seguro).
2. Conecta tu controlador MIDI y elige el puerto en el menu "Puerto MIDI".
3. Si deseas escuchar desde el navegador, activa la casilla "Reproducir audio local" (usa Web Audio). Tu controlador seguira sonando por su propio sintetizador.
4. Cambia el eje de simetria para ver el reflejo por armonia negativa. El poligono azul muestra el acorde detectado (pitch classes); el verde es el acorde negativo.
5. La opcion "Mantener notas" permite congelar el acorde actual para analizarlo.

## Estructura

```
app/
  __init__.py        # fabrica Flask + SocketIO y arranque opcional de MIDI Python
  config.py          # configuracion
  routes.py          # endpoints HTTP
  midi.py            # listener MIDI (solo si se activa USE_PYTHON_MIDI)
  theory/
    transformations.py  # Tn, In, reflexion, armonia negativa
  templates/index.html  # UI principal
  static/
    css/styles.css
    js/main.js
docs/
  architecture.md
  ROADMAP.md
  extract_spec.py
tests/
  test_transformations.py
```

## Notas sobre MIDI

- `USE_PYTHON_MIDI=False` por defecto: el MIDI se obtiene via Web MIDI desde el navegador, sin dependencias nativas.
- Si necesitas MIDI en Python (por ejemplo sin navegador), ajusta `app/config.py` y agrega `Mido` + `python-rtmidi` (versiones con wheel para Windows como 1.5.x).
- El audio integrado es opcional: casilla de verificacion en la UI. Usa osciladores sinte simples para referencia rapida.

## Pruebas

```bash
python -m pytest -q
```

## Roadmap sugerido

- Deteccion de acordes/escala y etiquetado automatico.
- Visualizacion extra (Tonnetz, circulo de quintas interactivo).
- Historial de acordes y exportacion de datos.
- Integracion con music21 para verificacion teorica.

