function $(s) { return document.querySelector(s); }

// Optional socket fallback (not used for MIDI now)
const socket = io();
socket.on('midi_status', (data) => { $('#midi-status').textContent = `MIDI: ${data.status}${data.port ? ' ('+data.port+')' : ''}`; });
socket.on('midi_event', (data) => { receiveNoteFromServer(data); });

// --- Names and helpers ---
const NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
function pcName(pc) { return NAMES[pc % 12]; }
function reflect(pc, axis) { return ((2*axis - (pc % 12)) % 12 + 12) % 12; }
function negativePc(pc, axis) { return reflect(pc, axis); }
const isBlackPc = (pc) => [1,3,6,8,10].includes(pc % 12);

// --- Global state ---
const STATE = {
  axis: 0,
  hold: false,
  showNegative: true,
  activeNotes: new Set(),
  pcCounts: Array(12).fill(0),
  noteToElem: new Map(),
  midiAccess: null,
  midiInputs: new Map(),
  currentInputId: null,
  synth: null,
  sustain: false,
  sustainedNotes: new Set(),
};

// --- UI wiring ---
(function initControls(){
  const sel = $('#axis-select');
  NAMES.forEach((n,i)=>{ const opt = document.createElement('option'); opt.value = i; opt.textContent = n; sel.appendChild(opt); });
  sel.value = '0';
  sel.addEventListener('change', ()=>{ STATE.axis = parseInt(sel.value,10); drawCircle(); });
  const portSel = $('#midi-port');
  portSel.addEventListener('change', ()=>{ connectToInput(portSel.value); });
  $('#audio-toggle').addEventListener('change', (e)=>{
    const enabled = e.target.checked;
    if (!STATE.synth) STATE.synth = new PolySynth();
    STATE.synth.setEnabled(enabled);
  });
  $('#show-negative').addEventListener('change', (e)=>{ STATE.showNegative = e.target.checked; drawCircle(); });
  $('#hold-keys').addEventListener('change', (e)=>{ STATE.hold = e.target.checked; if(!STATE.hold){ allNotesOff(); } });
  $('#clear-btn').addEventListener('click', ()=>{ allNotesOff(); });
  $('#panic-btn').addEventListener('click', ()=>{ if (!STATE.synth) STATE.synth = new PolySynth(); STATE.synth.setEnabled(true); STATE.synth.allOff(); });
})();

// --- Piano (SVG 88 keys) ---
function renderPiano(containerId='piano'){
  const start = 21; // A0
  const end = 108; // C8
  const whiteW = 26, whiteH = 140, blackW = 16, blackH = 88;
  const container = $('#'+containerId);
  container.innerHTML = '';
  STATE.noteToElem.clear();
  const svgNS = 'http://www.w3.org/2000/svg';

  // count whites to size svg
  let whiteCount = 0; for(let n=start;n<=end;n++){ if(!isBlackPc(n%12)) whiteCount++; }
  const width = whiteCount * whiteW + 2;
  const svg = document.createElementNS(svgNS,'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${whiteH}`);
  svg.setAttribute('width', width);
  svg.setAttribute('height', whiteH);

  const lastWhiteX = {}; // pc -> x of last white (for black anchors)
  let xw = 0;
  for(let n=start;n<=end;n++){
    const pc = n % 12;
    if(!isBlackPc(pc)){
      const g = document.createElementNS(svgNS,'g');
      const r = document.createElementNS(svgNS,'rect');
      r.setAttribute('x', xw);
      r.setAttribute('y', 0);
      r.setAttribute('width', whiteW);
      r.setAttribute('height', whiteH);
      r.setAttribute('class','white');
      r.dataset.note = n;
      r.addEventListener('mousedown', ()=>emitSimNote(n, 100));
      r.addEventListener('mouseup', ()=>emitSimNoteOff(n));
      g.appendChild(r);
      if (pc === 0 || pc === 7) { // label C and G lightly
        const t = document.createElementNS(svgNS,'text');
        t.setAttribute('x', xw + whiteW/2);
        t.setAttribute('y', whiteH-10);
        t.setAttribute('text-anchor','middle');
        t.setAttribute('class','label');
        t.textContent = pcName(pc);
        g.appendChild(t);
      }
      svg.appendChild(g);
      STATE.noteToElem.set(n, r);
      lastWhiteX[pc] = xw;
      xw += whiteW;
    } else {
      // anchor: map black pc -> preceding white pc
      const anchorMap = {1:0, 3:2, 6:5, 8:7, 10:9};
      const anchorPc = anchorMap[pc];
      const ax = lastWhiteX[anchorPc];
      if (ax !== undefined){
        const r = document.createElementNS(svgNS,'rect');
        r.setAttribute('x', ax + whiteW - blackW/2);
        r.setAttribute('y', 0);
        r.setAttribute('width', blackW);
        r.setAttribute('height', blackH);
        r.setAttribute('class','black');
        r.dataset.note = n;
        r.addEventListener('mousedown', ()=>emitSimNote(n, 100));
        r.addEventListener('mouseup', ()=>emitSimNoteOff(n));
        svg.appendChild(r);
        STATE.noteToElem.set(n, r);
      }
    }
  }
  container.appendChild(svg);
}

function setKeyOn(note, on){
  const el = STATE.noteToElem.get(note);
  if (!el) return;
  if(on) el.classList.add('on'); else el.classList.remove('on');
}

class PolySynth {
  constructor(){
    this.ctx = null;
    this.master = null;
    this.voices = new Map(); // note -> {osc,gain,timeout}
    this.enabled = false;
  }

  ensureCtx(){
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.18;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(()=>{});
    }
    return this.ctx;
  }

  setEnabled(flag){
    this.enabled = flag;
    if (!flag) {
      this.allOff();
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(()=>{});
      }
    } else {
      this.ensureCtx();
    }
  }

  freq(note){ return 440 * Math.pow(2, (note - 69) / 12); }

  noteOn(note, velocity=100){
    if (!this.enabled) return;
    const ctx = this.ensureCtx();
    if (!ctx || !this.master) return;
    const existing = this.voices.get(note);
    const gainVal = Math.max(0.05, Math.min(1, velocity / 100));
    if (existing) {
      existing.gain.gain.cancelScheduledValues(ctx.currentTime);
      existing.gain.gain.setTargetAtTime(gainVal * 0.25, ctx.currentTime, 0.01);
      return;
    }
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.frequency.value = this.freq(note);
    osc.connect(gain); gain.connect(this.master);
    osc.start();
    gain.gain.setTargetAtTime(gainVal * 0.25, ctx.currentTime, 0.01);
    const timeout = setTimeout(()=>{ this.forceOff(note); }, 10000); // failsafe 10s
    this.voices.set(note, {osc, gain, timeout});
  }

  noteOff(note){
    if (!this.enabled) return;
    const ctx = this.ctx;
    const voice = this.voices.get(note);
    if (!voice || !ctx) return;
    voice.gain.gain.cancelScheduledValues(ctx.currentTime);
    voice.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    setTimeout(()=>{
      voice.osc.stop();
      voice.osc.disconnect();
      voice.gain.disconnect();
      if (voice.timeout) clearTimeout(voice.timeout);
      this.voices.delete(note);
    }, 200);
  }

  forceOff(note){
    const v = this.voices.get(note);
    if (!v) return;
    try { v.osc.stop(); } catch(e){}
    try { v.osc.disconnect(); v.gain.disconnect(); } catch(e){}
    if (v.timeout) clearTimeout(v.timeout);
    this.voices.delete(note);
  }

  allOff(){
    for (const note of Array.from(this.voices.keys())) {
      this.noteOff(note);
    }
  }
}

// --- Circle drawing ---
const circleCanvas = $('#circle-canvas');
const ctx = circleCanvas.getContext('2d');
function resizeCanvas(){ const dpr = window.devicePixelRatio || 1; const cssW = circleCanvas.clientWidth; const cssH = circleCanvas.clientHeight; circleCanvas.width = Math.floor(cssW * dpr); circleCanvas.height = Math.floor(cssH * dpr); ctx.setTransform(dpr,0,0,dpr,0,0); drawCircle(); }
window.addEventListener('resize', resizeCanvas);

function drawCircle(){
  if(!ctx) return;
  const W = circleCanvas.width / (window.devicePixelRatio||1) || 700;
  const H = circleCanvas.height / (window.devicePixelRatio||1) || 520;
  ctx.clearRect(0,0,W,H);
  const cx = W/2, cy = H/2, R = Math.min(W,H)*0.38;

  // background ring
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#2b3443';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.stroke();

  // ticks + labels
  for(let pc=0; pc<12; pc++){
    const ang = -Math.PI/2 + pc * (2*Math.PI/12);
    const x1 = Math.cos(ang)*R, y1 = Math.sin(ang)*R;
    const x0 = Math.cos(ang)*(R-10), y0 = Math.sin(ang)*(R-10);
    ctx.strokeStyle = '#3c4a61'; ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y1); ctx.stroke();
    // label
    const lx = Math.cos(ang)*(R+18), ly = Math.sin(ang)*(R+18);
    ctx.fillStyle = '#b7c7e3'; ctx.font = '12px Inter, system-ui'; ctx.textAlign = 'center'; ctx.textBaseline='middle';
    ctx.fillText(pcName(pc), lx, ly);
  }

  // axis line (dotted)
  const a = STATE.axis;
  const angA = -Math.PI/2 + a * (2*Math.PI/12);
  const angB = angA + Math.PI; // opposite (a+6)
  const xA = Math.cos(angA)*R, yA = Math.sin(angA)*R;
  const xB = Math.cos(angB)*R, yB = Math.sin(angB)*R;
  ctx.setLineDash([6,6]); ctx.strokeStyle = '#a77bf3'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xA,yA); ctx.lineTo(xB,yB); ctx.stroke(); ctx.setLineDash([]);

  // active PCs
  const pcs = [];
  for(let pc=0; pc<12; pc++){ if(STATE.pcCounts[pc]>0) pcs.push(pc); }
  // polygon (current chord)
  if(pcs.length){
    const ringR = R*0.95;
    const points = pcs.map(pc=>{ const ang = -Math.PI/2 + pc*(2*Math.PI/12); return [Math.cos(ang)*ringR, Math.sin(ang)*ringR, pc, ang]; })
                      .sort((a,b)=>a[3]-b[3]);
    ctx.fillStyle = 'rgba(122, 162, 247, 0.25)';
    ctx.strokeStyle = '#7aa2f7'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
    for(let i=1;i<points.length;i++){ ctx.lineTo(points[i][0], points[i][1]); }
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // negative polygon
    if (STATE.showNegative) {
      const negPcs = Array.from(new Set(points.map(p=>negativePc(p[2], a))));
      if (negPcs.length) {
        const npoints = negPcs.map(pc=>{ const ang = -Math.PI/2 + pc*(2*Math.PI/12); return [Math.cos(ang)*ringR, Math.sin(ang)*ringR, ang]; })
                              .sort((a,b)=>a[2]-b[2]);
        ctx.strokeStyle = '#7ee787'; ctx.fillStyle = 'rgba(126, 231, 135, 0.2)';
        ctx.beginPath(); ctx.moveTo(npoints[0][0], npoints[0][1]);
        for(let i=1;i<npoints.length;i++){ ctx.lineTo(npoints[i][0], npoints[i][1]); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
  }
  ctx.restore();
  updateChordLabels();
}

// --- MIDI handling ---
function noteOn(note, velocity){
  STATE.activeNotes.add(note);
  const pc = note % 12; STATE.pcCounts[pc]++;
  setKeyOn(note, true);
  if (STATE.synth?.enabled) STATE.synth.noteOn(note, velocity);
  updateEventBox('note_on', note, velocity);
  drawCircle();
}
function noteOff(note){
  if (STATE.synth?.enabled) STATE.synth.noteOff(note);
  updateEventBox('note_off', note, 0);
  if (STATE.sustain) {
    // retener mientras el pedal esta activo
    STATE.sustainedNotes.add(note);
    return;
  }
  if(!STATE.hold){
    STATE.activeNotes.delete(note);
    const pc = note % 12; STATE.pcCounts[pc] = Math.max(0, STATE.pcCounts[pc]-1);
    setKeyOn(note, false);
    drawCircle();
  }
}
function allNotesOff(){
  if (STATE.synth?.enabled) STATE.synth.allOff();
  for(const n of Array.from(STATE.activeNotes)){ setKeyOn(n, false); }
  STATE.activeNotes.clear(); STATE.pcCounts.fill(0); drawCircle();
}

function updateEventBox(type, note, velocity){
  const pc = note % 12; const neg = negativePc(pc, STATE.axis);
  $('#event-box').textContent = JSON.stringify({ type, note, pc, name: pcName(pc), negative_pc: neg, negative_name: pcName(neg), velocity });
}

function receiveNoteFromServer(data){
  if (data.type === 'note_on' && data.velocity > 0) noteOn(data.note, data.velocity);
  else if (data.type === 'note_off' || (data.type === 'note_on' && data.velocity === 0)) noteOff(data.note);
}

// --- Web MIDI ---
async function setupWebMIDI(){
  if (!('requestMIDIAccess' in navigator)) { $('#midi-status').textContent = 'MIDI: Web MIDI no disponible (usa Chrome/Edge)'; return; }
  try {
    const access = await navigator.requestMIDIAccess({ sysex: false });
    STATE.midiAccess = access;
    const updateInputs = () => {
      const select = $('#midi-port');
      select.innerHTML = '';
      STATE.midiInputs.clear();
      const inputs = Array.from(access.inputs.values());
      if (inputs.length === 0) {
        $('#midi-status').textContent = 'MIDI: sin dispositivos (Web MIDI)';
        const opt = document.createElement('option'); opt.textContent = 'Sin dispositivos'; opt.value = ''; select.appendChild(opt);
        STATE.currentInputId = null;
        return;
      }
      // Opciones especiales: auto / todos
      const optAuto = document.createElement('option'); optAuto.value = 'auto'; optAuto.textContent = 'Auto (primero disponible)'; select.appendChild(optAuto);
      const optAll = document.createElement('option'); optAll.value = 'all'; optAll.textContent = 'Todos los puertos'; select.appendChild(optAll);

      inputs.forEach((inp, idx)=>{
        STATE.midiInputs.set(inp.id, inp);
        const opt = document.createElement('option');
        opt.value = inp.id;
        opt.textContent = inp.name || `Dispositivo ${idx+1}`;
        select.appendChild(opt);
      });
      const desired = STATE.currentInputId && (STATE.midiInputs.has(STATE.currentInputId) || ['auto','all'].includes(STATE.currentInputId))
        ? STATE.currentInputId
        : 'auto';
      select.value = desired;
      connectToInput(desired);
    };
    updateInputs();
    access.onstatechange = updateInputs;
  } catch (err) {
    $('#midi-status').textContent = 'MIDI: error Web MIDI';
    console.error(err);
  }
}

function connectToInput(id){
  const select = $('#midi-port');
  if (!id) {
    $('#midi-status').textContent = 'MIDI: sin dispositivo seleccionado';
    select.value = '';
    return;
  }
  // Limpia listeners anteriores
  if (STATE.currentInputId) {
    if (STATE.currentInputId === 'all') {
      STATE.midiInputs.forEach((port)=> port.onmidimessage = null);
    } else {
      const prev = STATE.midiInputs.get(STATE.currentInputId);
      if (prev) prev.onmidimessage = null;
    }
  }

  STATE.currentInputId = id;
  if (id === 'all') {
    STATE.midiInputs.forEach(async (port) => {
      try { await port.open(); } catch(e) { console.warn('No se pudo abrir puerto MIDI', port.name, e); }
      port.onmidimessage = handleMIDIMessage;
    });
    $('#midi-status').textContent = 'MIDI: escuchando TODOS los puertos';
    return;
  }
  if (id === 'auto') {
    const first = Array.from(STATE.midiInputs.values())[0];
    if (!first) { $('#midi-status').textContent = 'MIDI: sin puertos activos'; return; }
    STATE.currentInputId = first.id;
    id = first.id;
  }
  const input = STATE.midiInputs.get(id);
  if (!input) { $('#midi-status').textContent = 'MIDI: dispositivo no disponible'; return; }
  (async () => {
    try { await input.open(); } catch(e) { console.warn('No se pudo abrir puerto MIDI', input.name, e); }
    input.onmidimessage = handleMIDIMessage;
    $('#midi-status').textContent = `MIDI: Web MIDI conectado (${input.name || 'dispositivo'})`;
  })();
}

function handleMIDIMessage(e){
  const [status, d1=0, d2=0] = e.data;
  const cmd = status & 0xf0;
  const ch = status & 0x0f; // 0..15
  // Debug a consola para diagnostico
  console.debug('MIDI msg', {raw: Array.from(e.data), cmd: '0x'+cmd.toString(16), ch});
  if (cmd === 0x90 && d2 > 0) {
    noteOn(d1, d2);
  } else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) {
    noteOff(d1);
  } else if (cmd === 0xB0 && d1 === 64) { // sustain pedal
    const on = d2 >= 64;
    STATE.sustain = on;
    if (!on) {
      // liberar lo sostenido
      const toRelease = Array.from(STATE.sustainedNotes);
      STATE.sustainedNotes.clear();
      toRelease.forEach(n => {
        STATE.activeNotes.delete(n);
        const pc = n % 12; STATE.pcCounts[pc] = Math.max(0, STATE.pcCounts[pc]-1);
        setKeyOn(n, false);
        if (STATE.synth?.enabled) STATE.synth.noteOff(n);
      });
      drawCircle();
    }
  } else {
    // otros mensajes: CC, pitch bend, aftertouch...
    // los ignoramos por ahora, pero dejamos un rastro visual mínimo
    $('#event-box').textContent = JSON.stringify({type: 'midi', cmd: '0x'+cmd.toString(16), data: Array.from(e.data)});
  }
}

// ---- Chord detection ----
function currentPcs(){ const pcs=[]; for(let i=0;i<12;i++){ if(STATE.pcCounts[i]>0) pcs.push(i); } return pcs; }
function mod(n, m){ return ((n % m) + m) % m; }

const CHORD_TEMPLATES = [
  {name:'maj', iv:[0,4,7]},
  {name:'min', iv:[0,3,7]},
  {name:'dim', iv:[0,3,6]},
  {name:'aug', iv:[0,4,8]},
  {name:'sus2', iv:[0,2,7]},
  {name:'sus4', iv:[0,5,7]},
  {name:'7', iv:[0,4,7,10]},
  {name:'maj7', iv:[0,4,7,11]},
  {name:'m7', iv:[0,3,7,10]},
  {name:'m7b5', iv:[0,3,6,10]},
  {name:'dim7', iv:[0,3,6,9]},
  {name:'mMaj7', iv:[0,3,7,11]},
  {name:'augMaj7', iv:[0,4,8,11]},
];

const INTERVAL_NAMES = {
  0:'P1', 1:'m2', 2:'M2', 3:'m3', 4:'M3', 5:'P4', 6:'TT', 7:'P5', 8:'m6', 9:'M6', 10:'m7', 11:'M7'
};

function detectChord(pcs){
  if (pcs.length === 0) return null;
  if (pcs.length === 1) return { label: pcName(pcs[0]), basis: pcs };
  // try to match triads/sevenths under rotation (root detection)
  let best = null;
  for (let root=0; root<12; root++){
    const rot = new Set(pcs.map(p=>mod(p-root,12)));
    for (const tpl of CHORD_TEMPLATES){
      const miss = tpl.iv.filter(x=>!rot.has(x));
      const extra = Array.from(rot).filter(x=>!tpl.iv.includes(x));
      const score = miss.length + extra.length*1.5 + Math.abs(tpl.iv.length - rot.size)*0.5;
      if (best === null || score < best.score){
        best = {score, root, tpl, miss, extra};
      }
    }
  }
  if (!best) return null;
  // accept only if close enough
  if (best.score <= 1.5) {
    return { label: pcName(best.root) + chordSuffix(best.tpl.name), basis: pcs };
  }
  // 2-note intervals
  if (pcs.length === 2){
    const a = pcs[0], b = pcs[1]; const iv = mod(b-a,12); const ivn = INTERVAL_NAMES[iv]||iv;
    return { label: `${pcName(a)}–${pcName(b)} (${ivn})`, basis: pcs };
  }
  return { label: `Colección (${pcs.length} pcs)`, basis: pcs };
}

function chordSuffix(q){
  switch(q){
    case 'maj': return '';
    case 'min': return 'm';
    case 'dim': return 'dim';
    case 'aug': return 'aug';
    case 'sus2': return 'sus2';
    case 'sus4': return 'sus4';
    case '7': return '7';
    case 'maj7': return 'maj7';
    case 'm7': return 'm7';
    case 'm7b5': return 'm7b5';
    case 'dim7': return 'dim7';
    case 'mMaj7': return 'mMaj7';
    case 'augMaj7': return 'augMaj7';
    default: return q;
  }
}

function updateChordLabels(){
  const pcs = currentPcs();
  const chord = detectChord(pcs);
  $('#chord-current').textContent = chord ? chord.label : '—';
  // Negative chord naming
  const axis = STATE.axis;
  const negPcs = Array.from(new Set(pcs.map(p=>negativePc(p, axis)))).sort((a,b)=>a-b);
  const negChord = detectChord(negPcs);
  $('#chord-negative').textContent = negChord ? `Negativo: ${negChord.label}` : 'Negativo: —';
}

// Mouse simulation for testing
function emitSimNote(n, v){ noteOn(n, v); }
function emitSimNoteOff(n){ noteOff(n); }

// Boot
renderPiano();
resizeCanvas();
setupWebMIDI();
