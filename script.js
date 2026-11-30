const ANIMATIONS = [
  { id: 'flor',      name: 'Flor dos Dedos',   icon: '🌸', tag: 'webcam', desc: 'Afaste os dedos e a flor floresce. Junte e ela murcha.' },
  { id: 'coracao',   name: 'Coração de Palavras', icon: '❤️', tag: null,   desc: 'Palavras formando um coração.' },
  { id: 'flor_palavras', name: 'Flor de Palavras', icon: '🌸', tag: null,   desc: 'Palavras em pétalas coloridas.' },
  { id: 'estrela',   name: 'Estrela de Palavras', icon: '⭐', tag: null,   desc: 'Palavras em forma de estrela.' },
  { id: 'espiral',   name: 'Espiral Infinita', icon: '🌀', tag: null,   desc: 'Palavras em espiral colorida.' },
];

const menu = document.getElementById('menu');
const stage = document.getElementById('stage');
const grid = document.getElementById('card-grid');
const animArea = document.getElementById('anim-area');
const stageTitle = document.getElementById('stage-title');

let currentAnimation = null;
let cleanupFn = null;

ANIMATIONS.forEach(anim => {
  const btn = document.createElement('button');
  btn.className = 'card';
  btn.innerHTML = `
    <span class="icon">${anim.icon}</span>
    <span>${anim.name}</span>
    ${anim.tag ? `<span class="tag ${anim.tag}">${anim.tag}</span>` : ''}
  `;
  btn.addEventListener('click', () => openStage(anim));
  grid.appendChild(btn);
});

function openStage(anim) {
  if (cleanupFn) {
    cleanupFn();
    cleanupFn = null;
  }

  stageTitle.textContent = `${anim.icon} ${anim.name}`;
  animArea.innerHTML = '';
  menu.classList.add('hidden');
  stage.classList.remove('hidden');
  currentAnimation = anim;

  if (anim.id === 'flor') {
    cleanupFn = initFlor();
  } else if (anim.id === 'coracao') {
    cleanupFn = initCoracao();
  } else if (anim.id === 'flor_palavras') {
    cleanupFn = initFlorPalavras();
  } else if (anim.id === 'estrela') {
    cleanupFn = initEstrela();
  } else if (anim.id === 'espiral') {
    cleanupFn = initEspiral();
  } else {
    animArea.innerHTML = `<p class="placeholder">${anim.desc}<br><br>[ animação em construção ]</p>`;
  }
}

document.getElementById('btn-back').addEventListener('click', () => {
  if (cleanupFn) {
    cleanupFn();
    cleanupFn = null;
  }
  stage.classList.add('hidden');
  menu.classList.remove('hidden');
  animArea.innerHTML = '';
  currentAnimation = null;
});

// --- Flor dos Dedos (aranha-vermelha, Lycoris radiata) ---

function initFlor() {
  const HUD_H = 46;
  const FONT_PIXEL = "'Silkscreen', monospace";
  const FONT_MONO = "'VT323', monospace";
  const FONT_UI = "system-ui, -apple-system, 'Segoe UI', sans-serif";

  // Faixa de abertura dos dedos (distância polegar-indicador / tamanho da mão)
  const PINCH_CLOSED = 0.3;
  const PINCH_OPEN = 1.2;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const clamp01 = (v) => clamp(v, 0, 1);
  const smooth = (t) => t * t * (3 - 2 * t);
  const angleDiff = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const pad2 = (n) => String(n).padStart(2, '0');

  animArea.innerHTML = '';
  animArea.style.position = 'relative';

  const video = document.createElement('video');
  video.autoplay = true;
  video.muted = true;
  video.playsInline = true;
  video.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;';
  animArea.appendChild(video);

  const canvas = document.createElement('canvas');
  canvas.style.cssText = [
    'display:block',
    'width:min(100%,880px)',
    'aspect-ratio:4/3',
    'height:auto',
    'margin:0 auto',
    'border-radius:18px',
    'background:#0d0d12',
    'box-shadow:0 20px 60px rgba(255,40,80,0.18),0 0 0 1px rgba(255,255,255,0.06)',
    'touch-action:none'
  ].join(';');
  animArea.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  let width = 1;
  let height = 1;
  let dpr = 1;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  // ---------- estado ----------

  let mode = 'loading'; // 'loading' | 'camera' | 'mouse'
  let statusMsg = '';
  let disposed = false;
  let trackingOn = false;
  let hands = null;
  let camera = null;
  let frameId = null;
  let lastT = performance.now();
  const startT = lastT;

  const makeSlot = (seed) => ({
    seed,
    x: 0, y: 0, size: 60, value: 0, vel: 0, alpha: 0, seenAt: -1e9,
    tx: 0, ty: 0, tSize: 60, tValue: 0,
    thumb: { x: 0, y: 0 }, index: { x: 0, y: 0 },
    tThumb: { x: 0, y: 0 }, tIndex: { x: 0, y: 0 },
    fingers: true
  });
  const slots = [makeSlot(0.0), makeSlot(2.3)];
  const particles = [];

  // ---------- mouse (modo reserva) ----------

  const pointer = { x: 0, y: 0, down: false, init: false };
  const onPointerMove = (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
    pointer.init = true;
  };
  const onPointerDown = (e) => { onPointerMove(e); pointer.down = true; };
  const onPointerUp = () => { pointer.down = false; };
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerleave', onPointerUp);
  window.addEventListener('pointerup', onPointerUp);

  // ---------- rastreamento ----------

  function getView() {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh || video.readyState < 2) return null;
    const sc = Math.max(width / vw, height / vh);
    const dw = vw * sc;
    const dh = vh * sc;
    return { dx: (width - dw) / 2, dy: (height - dh) / 2, dw, dh };
  }

  function aim(s, t) {
    if (s.alpha < 0.05) {
      s.x = t.x; s.y = t.y; s.size = t.size; s.value = 0; s.vel = 0;
      if (t.thumb) {
        s.thumb.x = t.thumb.x; s.thumb.y = t.thumb.y;
        s.index.x = t.index.x; s.index.y = t.index.y;
      }
    }
    s.tx = t.x; s.ty = t.y; s.tSize = t.size; s.tValue = t.value;
    s.fingers = !!t.thumb;
    if (t.thumb) {
      s.tThumb.x = t.thumb.x; s.tThumb.y = t.thumb.y;
      s.tIndex.x = t.index.x; s.tIndex.y = t.index.y;
    }
    s.seenAt = performance.now();
  }

  function assign(found) {
    if (found.length >= 2) {
      aim(slots[0], found[0]);
      aim(slots[1], found[1]);
    } else if (found.length === 1) {
      const t = found[0];
      let s = null;
      let best = Infinity;
      for (const c of slots) {
        if (c.alpha > 0.05) {
          const d = Math.hypot(c.x - t.x, c.y - t.y);
          if (d < best) { best = d; s = c; }
        }
      }
      if (!s || best > width * 0.35) {
        s = slots.find((c) => c.alpha <= 0.05) || s || slots[t.x < width / 2 ? 0 : 1];
      }
      aim(s, t);
    }
  }

  function onResults(res) {
    if (disposed || !trackingOn) return;
    if (mode === 'loading') mode = 'camera';
    const view = getView();
    if (!view) return;
    const lms = (res.multiHandLandmarks || []).slice(0, 2);
    const P = (p) => ({ x: view.dx + (1 - p.x) * view.dw, y: view.dy + p.y * view.dh });

    const found = lms.map((l) => {
      const thumb = P(l[4]);
      const index = P(l[8]);
      const wrist = P(l[0]);
      const mcp = P(l[9]);
      const handScale = Math.max(1, Math.hypot(wrist.x - mcp.x, wrist.y - mcp.y));
      const ratio = Math.hypot(thumb.x - index.x, thumb.y - index.y) / handScale;
      return {
        x: (thumb.x + index.x) / 2,
        y: (thumb.y + index.y) / 2,
        thumb,
        index,
        size: clamp(handScale * 0.95, 36, 200),
        value: clamp01((ratio - PINCH_CLOSED) / (PINCH_OPEN - PINCH_CLOSED))
      };
    }).sort((a, b) => a.x - b.x);

    assign(found);
  }

  function stopTracking() {
    trackingOn = false;
    try {
      if (camera) Promise.resolve(camera.stop()).catch(() => {});
    } catch (e) { /* ignora */ }
    camera = null;
    const stream = video.srcObject;
    if (stream && stream.getTracks) stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  }

  function enableMouseMode(msg) {
    if (disposed) return;
    mode = 'mouse';
    statusMsg = msg || '';
    stopTracking();
  }

  function startTracking() {
    if (typeof Hands === 'undefined' || typeof Camera === 'undefined') {
      enableMouseMode('MediaPipe não carregou');
      return;
    }
    try {
      trackingOn = true;
      hands = new Hands({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
      });
      hands.setOptions({
        maxNumHands: 2,
        modelComplexity: 1,
        minDetectionConfidence: 0.6,
        minTrackingConfidence: 0.5
      });
      hands.onResults(onResults);

      camera = new Camera(video, {
        onFrame: async () => {
          if (disposed || !trackingOn) return;
          try {
            await hands.send({ image: video });
          } catch (e) {
            if (!disposed && trackingOn) {
              console.error('Falha no rastreamento:', e);
              enableMouseMode('Falha ao carregar o rastreamento');
            }
          }
        },
        width: 640,
        height: 480
      });
      camera.start().catch((e) => {
        console.error('Câmera indisponível:', e);
        enableMouseMode('Não consegui acessar a câmera');
      });
    } catch (e) {
      console.error('MediaPipe falhou:', e);
      enableMouseMode('Falha ao iniciar o MediaPipe');
    }
  }

  // ---------- desenho: base ----------

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBackdrop() {
    const view = getView();
    if (mode !== 'mouse' && view) {
      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1); // espelha, como um espelho
      ctx.drawImage(video, view.dx, view.dy, view.dw, view.dh);
      ctx.restore();
      ctx.fillStyle = 'rgba(10,6,16,0.22)';
      ctx.fillRect(0, 0, width, height);
    } else {
      const g = ctx.createRadialGradient(width / 2, height * 0.45, 0, width / 2, height * 0.45, Math.max(width, height) * 0.7);
      g.addColorStop(0, '#1d1020');
      g.addColorStop(1, '#0d0d12');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }
    const v = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.45, width / 2, height / 2, Math.max(width, height) * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, width, height);
  }

  // ---------- desenho: flor ----------

  function openness(b) {
    const v = Math.max(0, b);
    const extra = Math.max(0, v - 1) * 0.8;
    return {
      petals: smooth(clamp01(v)) + extra,
      stamens: smooth(clamp01((v - 0.12) / 0.88)) + extra
    };
  }

  function drawPetal(ang, len, w, curl, open, phase) {
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const px = -dy;
    const py = dx;
    const steps = 14;
    const wave = 0.012 + 0.012 * open;
    const curlEff = curl * (0.35 + 0.65 * Math.min(open, 1));
    const left = [];
    const right = [];

    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      const off = curlEff * len * u * u + Math.sin(u * 11 + phase) * wave * len * u;
      const cx = dx * len * u + px * off;
      const cy = dy * len * u + py * off;
      const doff = 2 * curlEff * len * u;
      const tx = dx * len + px * doff;
      const ty = dy * len + py * doff;
      const tl = Math.hypot(tx, ty) || 1;
      const nx = -ty / tl;
      const ny = tx / tl;
      const hw = w * Math.sin(Math.PI * Math.pow(u, 0.65)) * (1 - 0.35 * u) + w * 0.06;
      left.push([cx + nx * hw, cy + ny * hw]);
      right.push([cx - nx * hw, cy - ny * hw]);
    }

    const ex = dx * len + px * curlEff * len;
    const ey = dy * len + py * curlEff * len;
    const g = ctx.createLinearGradient(0, 0, ex, ey);
    g.addColorStop(0, '#6e0014');
    g.addColorStop(0.5, '#d1081f');
    g.addColorStop(1, '#ff3d50');

    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let k = 1; k <= steps; k++) ctx.lineTo(left[k][0], left[k][1]);
    for (let k = steps; k >= 0; k--) ctx.lineTo(right[k][0], right[k][1]);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,110,120,0.5)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // nervura central
    ctx.beginPath();
    for (let k = 0; k <= steps; k++) {
      const mx = (left[k][0] + right[k][0]) / 2;
      const my = (left[k][1] + right[k][1]) / 2;
      if (k === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
    }
    ctx.strokeStyle = 'rgba(255,190,190,0.3)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  function drawStamen(ang, len, side, o, S, time, j) {
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const px = -dy;
    const py = dx;
    const lift = len * 0.16 * o;
    const sway = Math.sin(time * 1.3 + j * 1.9) * len * 0.02;

    const c1x = dx * len * 0.4;
    const c1y = dy * len * 0.4;
    const c2x = dx * len * 0.8 + px * len * 0.14 * side;
    const c2y = dy * len * 0.8 + py * len * 0.14 * side - lift * 1.2;
    const ex = dx * len + sway;
    const ey = dy * len - lift;

    ctx.strokeStyle = '#ff2a3f';
    ctx.lineWidth = Math.max(1.1, S * 0.013);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
    ctx.stroke();

    // antera na ponta
    const r = Math.max(1.8, S * 0.026);
    const tip = Math.atan2(ey - c2y, ex - c2x);
    ctx.fillStyle = '#4a0712';
    ctx.beginPath();
    ctx.ellipse(ex, ey, r * 1.4, r, tip, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff9c8a';
    ctx.beginPath();
    ctx.arc(ex - r * 0.3, ey - r * 0.3, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLily(s, time) {
    if (s.alpha < 0.02) return;
    const o = openness(s.value);
    const S = s.size;
    const N = 6;
    const M = 7;

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.sin(time * 0.9 + s.seed) * 0.05);
    ctx.globalAlpha = s.alpha;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // pétalas: fechadas formam um botão apontando pra cima
    const pLen = S * (0.25 + 0.75 * o.petals);
    const pW = S * (0.07 + 0.05 * o.petals);
    for (let i = 0; i < N; i++) {
      const closed = -Math.PI / 2 + (i - (N - 1) / 2) * 0.17;
      const radial = (i / N) * Math.PI * 2 - Math.PI / 2 + s.seed * 0.4 + Math.sin(time * 1.1 + i * 1.7) * 0.04 * o.petals;
      const ang = closed + angleDiff(closed, radial) * clamp(o.petals, 0, 1.1);
      const curl = 0.28 + 0.1 * Math.sin(i * 2.1 + s.seed);
      const lenVar = 0.92 + 0.16 * ((i * 0.37 + s.seed) % 1);
      drawPetal(ang, pLen * lenVar, pW, curl, o.petals, i + s.seed * 5);
    }

    // estames longos que se abrem em arco
    const sLen = S * (0.3 + 1.4 * o.stamens);
    ctx.save();
    ctx.shadowColor = 'rgba(255,40,70,0.8)';
    ctx.shadowBlur = 10;
    for (let j = 0; j < M; j++) {
      const closed = -Math.PI / 2 + (j - (M - 1) / 2) * 0.1;
      const radial = (j / M) * Math.PI * 2 - Math.PI / 2 + 0.3 + s.seed * 0.4;
      const ang = closed + angleDiff(closed, radial) * clamp(o.stamens, 0, 1.1);
      const len = sLen * (0.85 + 0.3 * ((j * 0.618 + s.seed) % 1));
      drawStamen(ang, len, j % 2 ? 1 : -1, o.stamens, S, time, j);
    }
    ctx.restore();

    // miolo
    const cr = S * 0.06 * (0.6 + 0.4 * Math.min(o.petals, 1));
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, cr * 1.2);
    cg.addColorStop(0, '#ffe7a3');
    cg.addColorStop(1, '#b3121f');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, cr, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawGlow(s) {
    if (s.alpha < 0.02) return;
    const o = openness(s.value);
    const r = s.size * (0.9 + 1.6 * o.petals);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
    g.addColorStop(0, `rgba(255,40,70,${0.35 * s.alpha * (0.3 + 0.7 * Math.min(o.petals, 1))})`);
    g.addColorStop(1, 'rgba(255,40,70,0)');
    ctx.fillStyle = g;
    ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
    ctx.restore();
  }

  function drawStem(s, node, time) {
    if (s.alpha < 0.02) return;
    const a = s.alpha;
    const sway = Math.sin(time * 1.4 + s.seed * 3) * 10 * (0.4 + clamp01(s.value) * 0.6);
    const mx = (s.x + node.x) / 2 + sway;
    const my = s.y + (node.y - s.y) * 0.6;
    const g = ctx.createLinearGradient(s.x, s.y, node.x, node.y);
    g.addColorStop(0, `rgba(130,245,160,${a})`);
    g.addColorStop(1, `rgba(34,150,80,${a})`);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = `rgba(80,255,140,${0.55 * a})`;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = g;
    ctx.lineWidth = Math.max(2, s.size * 0.035);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.quadraticCurveTo(mx, my, node.x, node.y);
    ctx.stroke();
    ctx.restore();
  }

  function drawNode(node, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(90,255,150,0.8)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#8dffb0';
    ctx.beginPath();
    ctx.arc(node.x, node.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(141,255,176,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(node.x, node.y, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawFingers(s) {
    if (!s.fingers || s.alpha < 0.05) return;
    ctx.save();
    ctx.globalAlpha = s.alpha;
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(s.thumb.x, s.thumb.y);
    ctx.lineTo(s.index.x, s.index.y);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const p of [s.thumb, s.index]) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = `12px ${FONT_PIXEL}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 4;
    const lx = Math.min((s.thumb.x + s.index.x) / 2 + 16, width - 96);
    const ly = Math.min(Math.max(s.thumb.y, s.index.y) + 22, height - HUD_H - 14);
    ctx.fillStyle = '#fff';
    ctx.fillText('bloom', lx, ly);
    ctx.fillStyle = '#ff8aa8';
    ctx.fillText(clamp01(s.value).toFixed(2), lx + ctx.measureText('bloom ').width, ly);
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = `rgba(255,50,72,${clamp01(p.life) * 0.8})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r, p.r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ---------- desenho: interface ----------

  function drawStatus() {
    let title = '';
    let sub = '';
    let a = 1;
    if (mode === 'loading') {
      title = 'Abrindo a câmera...';
      sub = 'Permita o acesso para a flor seguir seus dedos';
    } else if (mode === 'mouse') {
      title = statusMsg ? `${statusMsg}. Usando o mouse.` : 'Modo mouse';
      sub = 'Mova o mouse e segure o clique para a flor abrir';
    } else {
      const seen = Math.max(slots[0].alpha, slots[1].alpha);
      a = 1 - clamp01(seen * 1.5);
      title = 'Mostre a mão';
      sub = 'Afaste polegar e indicador para a flor abrir';
    }
    if (a < 0.02) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#f4f4f8';
    ctx.font = `600 14px ${FONT_UI}`;
    ctx.fillText(title, width / 2, 28);
    ctx.fillStyle = '#c9c9d6';
    ctx.font = `12px ${FONT_UI}`;
    ctx.fillText(sub, width / 2, 48);
    ctx.restore();
  }

  function drawHud(elapsed, bloom) {
    const y0 = height - HUD_H;
    const cy = y0 + 28;
    ctx.save();
    ctx.fillStyle = 'rgba(14,14,20,0.94)';
    ctx.fillRect(0, y0, width, HUD_H);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(0, y0, width, 1);

    // régua
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    for (let rx = 12; rx < width - 12; rx += 16) {
      ctx.fillRect(rx, y0 + 4, 1, (rx - 12) % 80 === 0 ? 6 : 3);
    }

    ctx.textBaseline = 'middle';
    let x = 12;

    if (width >= 560) {
      ctx.font = `9px ${FONT_PIXEL}`;
      ctx.textAlign = 'center';
      roundRect(x, cy - 12, 64, 11, 3);
      ctx.fillStyle = '#f5a623';
      ctx.fill();
      ctx.fillStyle = '#1a1206';
      ctx.fillText('TIMECODE', x + 32, cy - 6);
      roundRect(x, cy + 1, 64, 11, 3);
      ctx.fillStyle = '#2a2a36';
      ctx.fill();
      ctx.fillStyle = '#9a9ab0';
      ctx.fillText('REALTIME', x + 32, cy + 7);
      x += 76;
    }

    // timecode a 30 quadros por segundo
    const total = Math.floor(elapsed * 30);
    const tc = `${pad2(Math.floor(total / 108000))}:${pad2(Math.floor(total / 1800) % 60)}:${pad2(Math.floor(total / 30) % 60)}:${pad2(total % 30)}`;
    roundRect(x, cy - 11, 104, 22, 4);
    ctx.fillStyle = '#0a0a0f';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = `18px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2f2f7';
    ctx.fillText(tc, x + 52, cy + 1);
    x += 112;

    if (width >= 380) {
      roundRect(x, cy - 11, 44, 22, 4);
      ctx.fillStyle = '#0a0a0f';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.stroke();
      ctx.fillStyle = '#ffb347';
      ctx.fillText(String(total % 1000), x + 22, cy + 1);
      x += 54;
    }

    if (width >= 480) {
      const tri = (cx, dir, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx + 5 * dir, cy);
        ctx.lineTo(cx - 4 * dir, cy - 6);
        ctx.lineTo(cx - 4 * dir, cy + 6);
        ctx.closePath();
        ctx.fill();
      };
      const bar = (cx) => { ctx.fillStyle = '#7d7d92'; ctx.fillRect(cx - 1, cy - 6, 2, 12); };
      bar(x + 3); tri(x + 10, -1, '#7d7d92');
      tri(x + 32, -1, '#7d7d92');
      roundRect(x + 46, cy - 11, 28, 22, 5);
      ctx.fillStyle = '#f5a623';
      ctx.fill();
      tri(x + 61, 1, '#1a1206');
      tri(x + 92, 1, '#7d7d92');
      tri(x + 110, 1, '#7d7d92'); bar(x + 117);
      x += 130;
    }

    // medidor de bloom
    x += 8;
    const mw = width - 12 - x - 46;
    if (mw >= 50) {
      ctx.font = `9px ${FONT_PIXEL}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8a8a9e';
      ctx.fillText('BLOOM', x, cy - 9);
      roundRect(x, cy + 1, mw, 6, 3);
      ctx.fillStyle = '#2a2a36';
      ctx.fill();
      if (bloom > 0.01) {
        const g = ctx.createLinearGradient(x, 0, x + mw, 0);
        g.addColorStop(0, '#ff6b9d');
        g.addColorStop(1, '#ff2a3f');
        roundRect(x, cy + 1, Math.max(6, mw * bloom), 6, 3);
        ctx.fillStyle = g;
        ctx.fill();
      }
      roundRect(x + mw * bloom - 2, cy - 2, 4, 12, 2);
      ctx.fillStyle = '#f5a623';
      ctx.fill();
      ctx.font = `17px ${FONT_MONO}`;
      ctx.fillStyle = '#ff8aa8';
      ctx.fillText(bloom.toFixed(2), x + mw + 10, cy + 4);
    }
    ctx.restore();
  }

  // ---------- loop ----------

  function update(now, dt) {
    const k = (r) => 1 - Math.exp(-r * dt);

    for (const s of slots) {
      const seen = mode === 'mouse' ? s === slots[0] : (now - s.seenAt < 200);
      if (seen) {
        s.x += (s.tx - s.x) * k(20);
        s.y += (s.ty - s.y) * k(20);
        s.size += (s.tSize - s.size) * k(8);
        s.thumb.x += (s.tThumb.x - s.thumb.x) * k(28);
        s.thumb.y += (s.tThumb.y - s.thumb.y) * k(28);
        s.index.x += (s.tIndex.x - s.index.x) * k(28);
        s.index.y += (s.tIndex.y - s.index.y) * k(28);
      }
      // mola: a flor abre com um leve repique
      const target = seen ? s.tValue : 0;
      s.vel += (target - s.value) * 130 * dt;
      s.vel *= Math.exp(-11 * dt);
      s.value = clamp(s.value + s.vel * dt, -0.05, 1.15);
      s.alpha += ((seen ? 1 : 0) - s.alpha) * k(seen ? 12 : 5);
      if (!seen && s.alpha < 0.01) s.alpha = 0;

      // pétalas soltas quando a flor está bem aberta
      if (s.alpha > 0.5 && s.value > 0.65 && particles.length < 70 && Math.random() < dt * 5 * s.value) {
        const ang = Math.random() * Math.PI * 2;
        const rr = s.size * (0.4 + Math.random() * 0.9);
        particles.push({
          x: s.x + Math.cos(ang) * rr,
          y: s.y + Math.sin(ang) * rr * 0.8,
          vx: (Math.random() - 0.5) * 30,
          vy: -10 - Math.random() * 20,
          r: s.size * (0.05 + Math.random() * 0.05),
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 4,
          life: 1
        });
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.vy += 90 * dt;
      p.vx *= Math.exp(-0.4 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.life -= dt * 0.5;
      if (p.life <= 0 || p.y > height) particles.splice(i, 1);
    }
  }

  function animate(now) {
    if (disposed) return;
    frameId = requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const time = (now - startT) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (mode === 'mouse') {
      aim(slots[0], {
        x: pointer.init ? pointer.x : width / 2,
        y: pointer.init ? pointer.y : height * 0.45,
        size: Math.min(width, height) * 0.16,
        value: pointer.down ? 1 : 0.18
      });
    }

    update(now, dt);

    drawBackdrop();

    const node = { x: width / 2, y: height - HUD_H - 12 };
    const active = slots.filter((s) => s.alpha > 0.02);
    active.forEach((s) => drawStem(s, node, time));
    active.forEach(drawGlow);
    if (active.length) drawNode(node, Math.max(...active.map((s) => s.alpha)));
    active.forEach((s) => drawLily(s, time));
    active.forEach(drawFingers);
    drawParticles();
    drawStatus();

    const bloom = Math.max(...slots.map((s) => clamp01(s.value) * s.alpha));
    drawHud((now - startT) / 1000, bloom);
  }

  startTracking();
  frameId = requestAnimationFrame(animate);

  return () => {
    disposed = true;
    if (frameId) cancelAnimationFrame(frameId);
    stopTracking();
    try {
      if (hands) Promise.resolve(hands.close()).catch(() => {});
    } catch (e) { /* ignora */ }
    ro.disconnect();
    window.removeEventListener('pointerup', onPointerUp);
  };
}

// --- Coração de Palavras ---

function initCoracao() {
  animArea.innerHTML = '';
  animArea.style.position = 'relative';

  const canvas = document.createElement('canvas');
  canvas.style.cssText = [
    'display:block',
    'width:min(100%,720px)',
    'aspect-ratio:1/1',
    'height:auto',
    'margin:0 auto',
    'border-radius:18px',
    'background:#0d0d12'
  ].join(';');
  animArea.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  let width, height, dpr;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.round(rect.width);
    height = Math.round(rect.height);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  const palavra = 'I love you';
  let frameId = null;
  let progress = 0;

  function animate() {
    ctx.fillStyle = '#0d0d12';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 14px Silkscreen';

    const total = 72;
    const toDraw = Math.floor(progress * total);

    for (let i = 0; i < toDraw; i++) {
      const angle = (i / total) * Math.PI * 2;
      const rad = angle;
      const x = 16 * Math.pow(Math.sin(rad), 3);
      const y = 13 * Math.cos(rad) - 5 * Math.cos(2 * rad) - 2 * Math.cos(3 * rad) - Math.cos(4 * rad);

      const scale = Math.min(width, height) / 35;
      const px = width / 2 + x * scale;
      const py = height / 2 + y * scale;

      const hue = 340 + (i / total) * 30;
      ctx.fillStyle = `hsl(${hue}, 80%, 60%)`;
      ctx.fillText(palavra, px, py);
    }

    if (progress < 1) {
      progress += 0.02;
      frameId = requestAnimationFrame(animate);
    }

    return () => {
      if (frameId) cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
    };
  }

  frameId = requestAnimationFrame(animate);

  return () => {
    if (frameId) cancelAnimationFrame(frameId);
    window.removeEventListener('resize', resize);
  };
}

// --- Flor de Palavras ---

function initFlorPalavras() {
  animArea.innerHTML = '';
  animArea.style.position = 'relative';

  const canvas = document.createElement('canvas');
  canvas.style.cssText = [
    'display:block',
    'width:min(100%,720px)',
    'aspect-ratio:1/1',
    'height:auto',
    'margin:0 auto',
    'border-radius:18px',
    'background:#0d0d12'
  ].join(';');
  animArea.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  let width, height, dpr;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.round(rect.width);
    height = Math.round(rect.height);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  const palavra = 'Te amo';
  const cores = ['#ff6b9d', '#ff9f1c', '#ffd166', '#6bcf7f', '#4d96ff'];
  let frameId = null;
  let progress = 0;

  function animate() {
    ctx.fillStyle = '#0d0d12';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 12px Silkscreen';

    const totalPetals = 12;
    const petalsDrawn = Math.floor(progress * totalPetals);

    for (let p = 0; p < petalsDrawn; p++) {
      ctx.fillStyle = cores[p % cores.length];

      for (let angle = 0; angle < 180; angle += 10) {
        const rad = (angle * Math.PI) / 180;
        const r = 100 + 30 * Math.sin(rad * 3);
        const x = r * Math.cos(rad);
        const y = r * Math.sin(rad);

        const rotation = (p * Math.PI) / 6;
        const rx = x * Math.cos(rotation) - y * Math.sin(rotation);
        const ry = x * Math.sin(rotation) + y * Math.cos(rotation);

        const scale = Math.min(width, height) / 280;
        const px = width / 2 + rx * scale;
        const py = height / 2 + ry * scale;

        ctx.fillText(palavra, px, py);
      }
    }

    if (progress < 1) {
      progress += 0.015;
      frameId = requestAnimationFrame(animate);
    }

    return () => {
      if (frameId) cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
    };
  }

  frameId = requestAnimationFrame(animate);

  return () => {
    if (frameId) cancelAnimationFrame(frameId);
    window.removeEventListener('resize', resize);
  };
}

// --- Estrela de Palavras ---

function initEstrela() {
  animArea.innerHTML = '';
  animArea.style.position = 'relative';

  const canvas = document.createElement('canvas');
  canvas.style.cssText = [
    'display:block',
    'width:min(100%,720px)',
    'aspect-ratio:1/1',
    'height:auto',
    'margin:0 auto',
    'border-radius:18px',
    'background:#0d0d12'
  ].join(';');
  animArea.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  let width, height, dpr;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.round(rect.width);
    height = Math.round(rect.height);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  const palavra = 'Você é especial';
  const cores = ['#ffd700', '#ff6b9d', '#00ff00', '#00ffff', '#ff00ff'];
  let frameId = null;
  let progress = 0;

  function animate() {
    ctx.fillStyle = '#0d0d12';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 10px Silkscreen';

    const total = 60;
    const toDraw = Math.floor(progress * total);

    for (let i = 0; i < toDraw; i++) {
      const angle = (i / total) * Math.PI * 2;
      const rad = angle;
      const r = 150 + 50 * Math.sin(rad * 5);

      const scale = Math.min(width, height) / 350;
      const x = width / 2 + r * Math.cos(rad) * scale;
      const y = height / 2 + r * Math.sin(rad) * scale;

      ctx.fillStyle = cores[i % cores.length];
      ctx.fillText(palavra, x, y);
    }

    if (progress < 1) {
      progress += 0.02;
      frameId = requestAnimationFrame(animate);
    }

    return () => {
      if (frameId) cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
    };
  }

  frameId = requestAnimationFrame(animate);

  return () => {
    if (frameId) cancelAnimationFrame(frameId);
    window.removeEventListener('resize', resize);
  };
}

// --- Espiral Infinita ---

function initEspiral() {
  animArea.innerHTML = '';
  animArea.style.position = 'relative';

  const canvas = document.createElement('canvas');
  canvas.style.cssText = [
    'display:block',
    'width:min(100%,720px)',
    'aspect-ratio:1/1',
    'height:auto',
    'margin:0 auto',
    'border-radius:18px',
    'background:#0d0d12'
  ].join(';');
  animArea.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  let width, height, dpr;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.round(rect.width);
    height = Math.round(rect.height);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  const palavra = 'Para sempre';
  let frameId = null;
  let progress = 0;

  function animate() {
    ctx.fillStyle = '#0d0d12';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 10px Silkscreen';

    const total = 200;
    const toDraw = Math.floor(progress * total);

    for (let i = 0; i < toDraw; i++) {
      const angle = i * 0.1;
      const r = i * 0.8;

      const scale = Math.min(width, height) / 250;
      const x = width / 2 + r * Math.cos(angle) * scale;
      const y = height / 2 + r * Math.sin(angle) * scale;

      const rVal = Math.floor(255 * (i / total));
      const gVal = Math.floor(255 * (1 - i / total));
      ctx.fillStyle = `rgb(${rVal}, ${gVal}, 255)`;
      ctx.fillText(palavra, x, y);
    }

    if (progress < 1) {
      progress += 0.01;
      frameId = requestAnimationFrame(animate);
    }

    return () => {
      if (frameId) cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
    };
  }

  frameId = requestAnimationFrame(animate);

  return () => {
    if (frameId) cancelAnimationFrame(frameId);
    window.removeEventListener('resize', resize);
  };
}