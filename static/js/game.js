'use strict';

// ============= DOM =============
const canvas        = document.getElementById('gameCanvas');
const ctx           = canvas.getContext('2d');
const scoreEl       = document.getElementById('score');
const highScoreEl   = document.getElementById('highScore');
const canvasWrapper = document.getElementById('canvasWrapper');
const startOverlay  = document.getElementById('startOverlay');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const pauseOverlay  = document.getElementById('pauseOverlay');
const finalScoreEl  = document.getElementById('finalScore');
const finalBestEl   = document.getElementById('finalBest');

// ============= CONSTANTS =============
const CELL = 20;

const SPEED_TABLE = [
  { at: 0,   ms: 150 },
  { at: 60,  ms: 130 },
  { at: 120, ms: 108 },
  { at: 200, ms: 88 },
  { at: 300, ms: 70 },
];

// Snake gradient stops: green → cyan → blue
const GRAD_STOPS = [
  { r: 34,  g: 197, b: 94  },
  { r: 6,   g: 182, b: 212 },
  { r: 59,  g: 130, b: 246 },
];

const OPPOSITE = { UP: 'DOWN', DOWN: 'UP', LEFT: 'RIGHT', RIGHT: 'LEFT' };
const DELTA    = { UP: [0,-1], DOWN: [0,1], LEFT: [-1,0], RIGHT: [1,0] };

// ============= STATE =============
let gameState = 'idle';   // idle | playing | paused | gameover
let snake, food, dir, nextDir, score, highScore;
let cols, rows;
let particles = [];
let floats    = [];       // floating "+10" texts
let foodPulse = 0;
let rafId, lastTick = 0, tickMs = 150, gameOverTimer = null;

// ============= CANVAS SIZE =============
function resizeCanvas() {
  const wPad    = 28;
  const hHeader = 78;
  const hDpad   = (window.innerWidth <= 600 || window.matchMedia('(hover:none)').matches) ? 210 : 0;
  const hGap    = 46;

  const avail = Math.min(
    window.innerWidth - wPad * 2,
    window.innerHeight - hHeader - hDpad - hGap,
    460
  );
  const size = Math.floor(avail / CELL) * CELL;
  canvas.width  = size;
  canvas.height = size;
  cols = size / CELL;
  rows = size / CELL;
}

// ============= GAME INIT =============
function initGame() {
  const cx = Math.floor(cols / 2);
  const cy = Math.floor(rows / 2);
  snake    = [{ x: cx, y: cy }, { x: cx-1, y: cy }, { x: cx-2, y: cy }];
  dir      = 'RIGHT';
  nextDir  = 'RIGHT';
  score    = 0;
  particles = [];
  floats    = [];
  foodPulse = 0;
  tickMs    = 150;
  highScore = parseInt(localStorage.getItem('snakeHS') || '0');
  scoreEl.textContent     = '0';
  highScoreEl.textContent = highScore;
  placeFood();
}

function placeFood() {
  const used = new Set(snake.map(s => `${s.x},${s.y}`));
  let pos, attempts = 0;
  do {
    pos = { x: Math.floor(Math.random() * cols), y: Math.floor(Math.random() * rows) };
  } while (used.has(`${pos.x},${pos.y}`) && ++attempts < cols * rows);
  food = pos;
}

function currentTickMs() {
  let ms = 150;
  for (const lvl of SPEED_TABLE) if (score >= lvl.at) ms = lvl.ms;
  return ms;
}

// ============= GAME TICK =============
function tick() {
  if (gameState !== 'playing') return;
  dir = nextDir;

  const [dx, dy] = DELTA[dir];
  const head = { x: snake[0].x + dx, y: snake[0].y + dy };

  if (head.x < 0 || head.x >= cols || head.y < 0 || head.y >= rows) { endGame(); return; }
  for (let i = 0; i < snake.length - 1; i++) {
    if (snake[i].x === head.x && snake[i].y === head.y) { endGame(); return; }
  }

  snake.unshift(head);

  if (head.x === food.x && head.y === food.y) {
    score += 10;
    if (score > highScore) {
      highScore = score;
      localStorage.setItem('snakeHS', highScore);
      highScoreEl.textContent = highScore;
    }
    scoreEl.textContent = score;
    scoreEl.classList.remove('bump');
    void scoreEl.offsetWidth;
    scoreEl.classList.add('bump');
    setTimeout(() => scoreEl.classList.remove('bump'), 200);

    const fx = food.x * CELL + CELL / 2;
    const fy = food.y * CELL + CELL / 2;
    spawnParticles(fx, fy);
    floats.push({ x: fx, y: fy - 4, vy: -1.4, life: 1 });

    tickMs = currentTickMs();
    placeFood();
  } else {
    snake.pop();
  }
}

function spawnParticles(fx, fy) {
  for (let i = 0; i < 20; i++) {
    const angle = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.5;
    const spd   = 1.2 + Math.random() * 3.8;
    particles.push({
      x: fx, y: fy,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      life: 1,
      decay: 0.033 + Math.random() * 0.038,
      r: 2 + Math.random() * 2.5,
      hue: 32 + Math.random() * 28,
    });
  }
}

function endGame() {
  gameState = 'gameover';
  cancelAnimationFrame(rafId);
  canvasWrapper.classList.add('shaking');
  setTimeout(() => canvasWrapper.classList.remove('shaking'), 400);
  const capturedScore = score, capturedBest = highScore;
  if (gameOverTimer) clearTimeout(gameOverTimer);
  gameOverTimer = setTimeout(() => {
    finalScoreEl.textContent = capturedScore;
    finalBestEl.textContent  = capturedBest;
    finalBestEl.classList.toggle('highlight', capturedScore >= capturedBest && capturedBest > 0);
    gameOverOverlay.classList.remove('hidden');
    gameOverTimer = null;
  }, 220);
  drawFrame();
}

// ============= RENDERING =============
function lerp3(a, b, t) {
  return {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  };
}

function snakeColor(i, len) {
  const t = i / Math.max(len - 1, 1);
  const c = t < 0.5
    ? lerp3(GRAD_STOPS[0], GRAD_STOPS[1], t * 2)
    : lerp3(GRAD_STOPS[1], GRAD_STOPS[2], (t - 0.5) * 2);
  return `rgb(${c.r},${c.g},${c.b})`;
}

function rrect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y,     x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x,     y + h, r);
  ctx.arcTo(x,     y + h, x,     y,     r);
  ctx.arcTo(x,     y,     x + w, y,     r);
  ctx.closePath();
}

function drawBg() {
  const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  g.addColorStop(0,    '#0d0221');
  g.addColorStop(0.45, '#130428');
  g.addColorStop(1,    '#1e1052');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Soft ambient light
  const glow = ctx.createRadialGradient(
    canvas.width * 0.82, canvas.height * 0.12, 0,
    canvas.width * 0.82, canvas.height * 0.12, canvas.width * 0.75
  );
  glow.addColorStop(0, 'rgba(124,58,237,0.08)');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.022)';
  ctx.lineWidth   = 0.5;
  for (let x = 0; x <= cols; x++) {
    ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, canvas.height); ctx.stroke();
  }
  for (let y = 0; y <= rows; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(canvas.width, y * CELL); ctx.stroke();
  }
}

function drawFood() {
  foodPulse += 0.065;
  const pulse = Math.sin(foodPulse);
  const cx = food.x * CELL + CELL / 2;
  const cy = food.y * CELL + CELL / 2;
  const base = CELL / 2 - 3;
  const r    = base + pulse * 0.9;

  // Outer glow rings
  for (let i = 3; i >= 1; i--) {
    const alpha = 0.065 * i;
    const rad   = r + i * 5 + pulse;
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    rg.addColorStop(0, `rgba(245,158,11,${alpha * 1.8})`);
    rg.addColorStop(0.6, `rgba(245,158,11,${alpha})`);
    rg.addColorStop(1, 'transparent');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
  }

  // Orb body
  ctx.save();
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur  = 14 + pulse * 6;
  const og = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, 0, cx, cy, r);
  og.addColorStop(0,   '#fffde7');
  og.addColorStop(0.3, '#fde68a');
  og.addColorStop(0.75,'#f59e0b');
  og.addColorStop(1,   '#92400e');
  ctx.fillStyle = og;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Specular shine
  ctx.save();
  ctx.globalAlpha = 0.55;
  const sg = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.42, 0, cx - r * 0.1, cy - r * 0.1, r * 0.65);
  sg.addColorStop(0, 'rgba(255,255,255,0.65)');
  sg.addColorStop(1, 'transparent');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.arc(cx - r * 0.18, cy - r * 0.18, r * 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSnake() {
  const len = snake.length;

  // Draw tail → head so head renders on top
  for (let i = len - 1; i >= 0; i--) {
    const seg  = snake[i];
    const col  = snakeColor(i, len);
    const px   = seg.x * CELL + 2;
    const py   = seg.y * CELL + 2;
    const size = CELL - 4;
    const rad  = (i === 0 || i === len - 1) ? 8 : 5;

    ctx.save();
    if (i === 0) { ctx.shadowColor = col; ctx.shadowBlur = 16; }
    ctx.fillStyle = col;
    rrect(px, py, size, size, rad);
    ctx.fill();

    // Inner shine
    const shine = ctx.createLinearGradient(px, py, px + size, py + size);
    shine.addColorStop(0,   'rgba(255,255,255,0.24)');
    shine.addColorStop(0.4, 'rgba(255,255,255,0.06)');
    shine.addColorStop(1,   'rgba(0,0,0,0.14)');
    ctx.fillStyle = shine;
    rrect(px, py, size, size, rad);
    ctx.fill();
    ctx.restore();
  }

  if (len > 0) drawEyes();
}

function drawEyes() {
  const h  = snake[0];
  const cx = h.x * CELL + CELL / 2;
  const cy = h.y * CELL + CELL / 2;
  const off = 4;

  const eyePos = {
    RIGHT: [{ x: cx+3, y: cy-off }, { x: cx+3, y: cy+off }],
    LEFT:  [{ x: cx-3, y: cy-off }, { x: cx-3, y: cy+off }],
    UP:    [{ x: cx-off, y: cy-3 }, { x: cx+off, y: cy-3 }],
    DOWN:  [{ x: cx-off, y: cy+3 }, { x: cx+off, y: cy+3 }],
  }[dir];

  eyePos.forEach(e => {
    ctx.fillStyle = '#f0fdf4';
    ctx.beginPath(); ctx.arc(e.x, e.y, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0d0221';
    ctx.beginPath(); ctx.arc(e.x + 0.6, e.y + 0.6, 1.5, 0, Math.PI * 2); ctx.fill();
  });
}

function drawParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle   = `hsl(${p.hue},95%,65%)`;
    ctx.shadowColor = `hsl(${p.hue},95%,65%)`;
    ctx.shadowBlur  = 7;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    p.x += p.vx; p.y += p.vy;
    p.vx *= 0.91; p.vy *= 0.91;
    p.life -= p.decay;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

function drawFloats() {
  ctx.textAlign = 'center';
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.font        = 'bold 13px "Space Grotesk", sans-serif';
    ctx.fillStyle   = '#f59e0b';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur  = 10;
    ctx.fillText('+10', f.x, f.y);
    ctx.restore();
    f.y += f.vy; f.life -= 0.028;
    if (f.life <= 0) floats.splice(i, 1);
  }
}

function drawFrame() {
  drawBg();
  drawParticles();
  drawFood();
  drawSnake();
  drawFloats();
}

// ============= GAME LOOP =============
function loop(ts) {
  if (gameState !== 'playing') return;
  if (ts - lastTick >= tickMs) { lastTick = ts; tick(); }
  if (gameState === 'playing') { drawFrame(); rafId = requestAnimationFrame(loop); }
}

// ============= FLOW =============
function startGame() {
  if (gameOverTimer) { clearTimeout(gameOverTimer); gameOverTimer = null; }
  resizeCanvas();
  initGame();
  gameState = 'playing';
  startOverlay.classList.add('hidden');
  gameOverOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  canvasWrapper.classList.add('game-active');
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(ts => { lastTick = ts; rafId = requestAnimationFrame(loop); });
}

function togglePause() {
  if (gameState === 'playing') {
    gameState = 'paused';
    cancelAnimationFrame(rafId);
    pauseOverlay.classList.remove('hidden');
  } else if (gameState === 'paused') {
    gameState = 'playing';
    pauseOverlay.classList.add('hidden');
    rafId = requestAnimationFrame(ts => { lastTick = ts; rafId = requestAnimationFrame(loop); });
  }
}

// ============= KEYBOARD =============
const KEY_MAP = {
  ArrowUp:'UP', ArrowDown:'DOWN', ArrowLeft:'LEFT', ArrowRight:'RIGHT',
  w:'UP', s:'DOWN', a:'LEFT', d:'RIGHT',
  W:'UP', S:'DOWN', A:'LEFT', D:'RIGHT',
};

document.addEventListener('keydown', e => {
  if (['Space','Escape','p','P'].includes(e.key) || e.code === 'Space') {
    e.preventDefault();
    if (gameState === 'playing' || gameState === 'paused') togglePause();
    return;
  }
  const nd = KEY_MAP[e.key];
  if (!nd) return;
  e.preventDefault();
  if (gameState === 'idle' || gameState === 'gameover') { startGame(); return; }
  if (gameState === 'paused') { togglePause(); }
  if (OPPOSITE[dir] !== nd) nextDir = nd;
});

// ============= TOUCH SWIPE =============
let touchOrigin = null;
canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  touchOrigin = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: false });

canvas.addEventListener('touchend', e => {
  e.preventDefault();
  if (!touchOrigin) return;
  const dx = e.changedTouches[0].clientX - touchOrigin.x;
  const dy = e.changedTouches[0].clientY - touchOrigin.y;
  touchOrigin = null;
  if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
  const nd = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'RIGHT' : 'LEFT') : (dy > 0 ? 'DOWN' : 'UP');
  if (gameState === 'idle' || gameState === 'gameover') { startGame(); return; }
  if (gameState === 'paused') { togglePause(); return; }
  if (OPPOSITE[dir] !== nd) nextDir = nd;
}, { passive: false });

canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

// ============= D-PAD BUTTONS =============
function bindDpad(id, dirName) {
  const btn = document.getElementById(id);
  if (!btn) return;
  const act = () => {
    if (gameState === 'idle' || gameState === 'gameover') { startGame(); return; }
    if (gameState === 'paused') { togglePause(); return; }
    if (OPPOSITE[dir] !== dirName) nextDir = dirName;
  };
  btn.addEventListener('touchstart', e => { e.preventDefault(); act(); }, { passive: false });
  btn.addEventListener('click', act);
}

bindDpad('btnUp',    'UP');
bindDpad('btnDown',  'DOWN');
bindDpad('btnLeft',  'LEFT');
bindDpad('btnRight', 'RIGHT');

const pauseBtn = document.getElementById('pauseBtn');
if (pauseBtn) {
  pauseBtn.addEventListener('touchstart', e => {
    e.preventDefault();
    if (gameState === 'playing' || gameState === 'paused') togglePause();
  }, { passive: false });
  pauseBtn.addEventListener('click', () => {
    if (gameState === 'playing' || gameState === 'paused') togglePause();
  });
}

// ============= UI BUTTONS =============
document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('restartBtn').addEventListener('click', startGame);
document.getElementById('resumeBtn').addEventListener('click', togglePause);

// ============= RESIZE =============
let resizeDebounce;
window.addEventListener('resize', () => {
  clearTimeout(resizeDebounce);
  resizeDebounce = setTimeout(() => {
    resizeCanvas();
    if (gameState === 'idle' || gameState === 'gameover') drawFrame();
  }, 120);
});

// ============= IDLE ANIMATION =============
function idleLoop() {
  if (gameState !== 'idle') return;
  foodPulse += 0.055;
  drawBg();
  drawFood();
  requestAnimationFrame(idleLoop);
}

// ============= BOOT =============
resizeCanvas();
highScore = parseInt(localStorage.getItem('snakeHS') || '0');
highScoreEl.textContent = highScore;
initGame();
gameState = 'idle';
requestAnimationFrame(idleLoop);
