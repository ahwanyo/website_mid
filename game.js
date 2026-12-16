/* =========================================
   KickFlip 滑板小遊戲 — game.js
   無限跑酷：空白鍵 / ↑ / 點畫面 = 跳
   ========================================= */

const W = 901, H = 327;          // 遊戲內部畫面大小（跟背景圖一樣）
const GROUND = 240;              // 腳底（滑板輪子）踩的高度
const CHAR_H = 142;              // 角色畫出來的高度
const CHAR_X = 95;               // 角色左邊的位置

/* 手感參數（想調跳躍高度、重力就改這裡） */
const GRAVITY = 2300;            // 越大掉得越快
const JUMP_V  = 580;             // 按一次的跳躍力道（小跳，約 73px 高）
const BIG_APEX = 102;            // 按兩次（二段跳）能跳到的最高高度 px（再高角色頭會超出畫面）
const SPEED_START = 360;         // 起始速度 px/秒
const SPEED_MAX   = 760;         // 最高速度

/* 每個角色「滑板底部」在原圖中的位置比例（用來對齊地面，不用改） */
const FOOT_RATIO = { A: 0.921, B: 0.966, C: 0.933 };

/* 障礙物：scale 縮放、box = 原圖中實際有東西的範圍 [x0, y0, x1, y1] */
const OBSTACLES = {
  small: { src: "game/obstacles/smallcone.png",  scale: 0.85, box: [9, 1, 71, 63] },
  big:   { src: "game/obstacles/bigcone.png",    scale: 0.95, box: [9, 45, 99, 133] },
  drain: { src: "game/obstacles/draincover.png", scale: 1.0,  box: [13, 21, 134, 74] },
};

/* ---------- DOM ---------- */
const stage   = document.getElementById("stage");
const canvas  = document.getElementById("canvas");
const ctx     = canvas.getContext("2d");
const hud     = document.getElementById("hud");
const scoreEl = document.getElementById("score");
const bestEl  = document.getElementById("best");
const selectScreen = document.getElementById("selectScreen");
const overScreen   = document.getElementById("overScreen");
const startBtn = document.getElementById("startBtn");
const retryBtn = document.getElementById("retryBtn");
const changeBtn = document.getElementById("changeBtn");
const pad = n => String(n).padStart(5, "0");

/* ---------- 圖片載入 ---------- */
const FRAMES = ["run", "jump_1", "jump_2", "jump_3", "jump_4"];
const img = { far: null, ground: null, obs: {}, chars: {} };

function load(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("讀不到圖片：" + src));
    i.src = src;
  });
}

async function loadAll() {
  const jobs = [];
  jobs.push(load("game/bg/far.png").then(i => img.far = i));
  jobs.push(load("game/bg/ground.png").then(i => img.ground = i));
  for (const k in OBSTACLES) jobs.push(load(OBSTACLES[k].src).then(i => img.obs[k] = i));
  for (const c of ["A", "B", "C"]) {
    img.chars[c] = {};
    for (const f of FRAMES) jobs.push(load(`game/characters/${c}/${f}.png`).then(i => img.chars[c][f] = i));
  }
  await Promise.all(jobs);
}

/* ---------- 畫布縮放（高解析螢幕也清楚） ---------- */
let scale = 1;
function fit() {
  const dpr = window.devicePixelRatio || 1;
  scale = Math.min(3, (stage.clientWidth / W) * dpr);
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
}
window.addEventListener("resize", fit);
fit();

/* ---------- 狀態 ---------- */
let state = "select";            // select / play / over
let selected = "A";
let best = 0;
try { best = parseInt(localStorage.getItem("kickflip_best") || "0", 10) || 0; } catch (e) {}
bestEl.textContent = pad(best);

let dist, speed, score, bgX, farX, obstacles, nextGap;
let player;
let jumpBuffer = 0;            // 提早按跳躍的緩衝時間（落地瞬間自動跳）
let last = 0, tAnim = 0, overAt = 0;

function reset() {
  dist = 0; speed = SPEED_START; score = 0; bgX = 0; farX = 0;
  obstacles = [];
  nextGap = 500;
  player = { y: 0, vy: 0, air: false, airT: 0, doubled: false };
  scoreEl.textContent = pad(0);
}
reset();

/* ---------- 選角 ---------- */
const CHARS = ["A", "B", "C"];
const viewerFallback = document.getElementById("viewerFallback");

function selectChar(c) {
  selected = c;
  document.documentElement.dataset.char = c;                       // 給 3D 檢視器讀
  document.querySelectorAll(".char").forEach(b => b.classList.toggle("is-active", b.dataset.char === c));
  viewerFallback.src = `game/characters/${c}/run.png`;             // 3D 讀不到時顯示的 2D 圖
  window.dispatchEvent(new CustomEvent("kf-char", { detail: c })); // 通知 3D 檢視器換模型
}
function cycleChar(dir) {
  selectChar(CHARS[(CHARS.indexOf(selected) + dir + CHARS.length) % CHARS.length]);
}
document.querySelectorAll(".char").forEach(btn => btn.addEventListener("click", () => selectChar(btn.dataset.char)));
document.querySelectorAll(".pick__arrow").forEach(btn => btn.addEventListener("click", () => cycleChar(+btn.dataset.dir)));
document.documentElement.dataset.char = selected;

/* ---------- 開始 / 結束 ---------- */
function startGame() {
  reset();
  state = "play";
  selectScreen.hidden = true;
  overScreen.hidden = true;
  hud.hidden = false;
}

function gameOver() {
  state = "over";
  overAt = performance.now();
  const isBest = score > best;
  if (isBest) {
    best = score;
    bestEl.textContent = pad(best);
    try { localStorage.setItem("kickflip_best", String(best)); } catch (e) {}
  }
  overScreen.hidden = false;
}

startBtn.addEventListener("click", startGame);
retryBtn.addEventListener("click", startGame);
changeBtn.addEventListener("click", () => {
  state = "select";
  reset();
  hud.hidden = true;
  overScreen.hidden = true;
  selectScreen.hidden = false;
});

/* ---------- 跳 ---------- */
function jump() {
  if (state !== "play") return;
  if (player.air) {
    if (!player.doubled) {                          // 空中再按一次 = 二段跳（大跳）
      const h = -player.y;                          // 目前離地高度
      if (h < BIG_APEX - 8) {
        player.vy = -Math.sqrt(2 * GRAVITY * (BIG_APEX - h));   // 剛好能跳到 BIG_APEX
        player.doubled = true;
      }
    } else {
      jumpBuffer = 0.12;                            // 兩次都用完：落地時自動再跳，比較好操作
    }
    return;
  }
  player.air = true;
  player.doubled = false;
  player.vy = -JUMP_V;
  player.airT = 0;
}

window.addEventListener("keydown", e => {
  if (state === "select" && (e.code === "ArrowLeft" || e.code === "ArrowRight")) {
    cycleChar(e.code === "ArrowLeft" ? -1 : 1);
    return;
  }
  if (["Space", "ArrowUp", "KeyW"].includes(e.code)) {
    e.preventDefault();
    if (e.repeat) return;
    if (state === "select") startGame();
    else if (state === "over") { if (performance.now() - overAt > 400) startGame(); }
    else jump();
  }
});
stage.addEventListener("pointerdown", e => {
  if (e.target.closest("button")) return;       // 按鈕自己處理
  if (state === "over") { if (performance.now() - overAt > 400) startGame(); return; }
  jump();
});

/* ---------- 障礙物 ---------- */
function spawn() {
  const r = Math.random();
  const list = r < 0.38 ? ["small"] : r < 0.62 ? ["big"] : r < 0.82 ? ["drain"] : ["small", "small"];
  let x = W + 30;
  let totalW = 0;
  list.forEach((k, i) => {
    const o = OBSTACLES[k];
    const w = (o.box[2] - o.box[0]) * o.scale;
    obstacles.push({ type: k, x: x, w });
    x += w + 14;
    totalW += w + 14;
  });
  // 下一個障礙至少要留出「能跳過去」的距離
  const minGap = speed * 0.78 + totalW;
  nextGap = minGap + Math.random() * speed * 0.7;
}

/* ---------- 更新 ---------- */
function update(dt) {
  if (state === "select") {                      // 選角時背景慢慢捲
    bgX = (bgX + 90 * dt) % (2 * W);
    farX = (farX + 25 * dt) % W;
    return;
  }
  if (state !== "play") return;

  speed = Math.min(SPEED_MAX, SPEED_START + dist / 60);
  dist += speed * dt;
  bgX = (bgX + speed * dt) % (2 * W);
  farX = (farX + speed * 0.28 * dt) % W;
  score = Math.floor(dist / 10);
  scoreEl.textContent = pad(score);

  // 角色
  if (player.air) {
    player.airT += dt;
    player.vy += GRAVITY * dt;
    player.y += player.vy * dt;
    if (player.y >= 0) {
      player.y = 0; player.vy = 0; player.air = false;
      if (jumpBuffer > 0) { jumpBuffer = 0; jump(); }
    }
  }
  if (jumpBuffer > 0) jumpBuffer -= dt;
  if (false) {
  }

  // 障礙
  nextGap -= speed * dt;
  if (nextGap <= 0) spawn();
  obstacles.forEach(o => o.x -= speed * dt);
  obstacles = obstacles.filter(o => o.x + o.w > -40);

  // 碰撞（判定框比圖片小一點，比較不會「明明沒碰到卻死掉」）
  const cw = CHAR_H * 254 / 320;
  const pb = {
    l: CHAR_X + cw * 0.30,
    r: CHAR_X + cw * 0.70,
    t: GROUND + player.y - CHAR_H * 0.62,
    b: GROUND + player.y - 4,
  };
  for (const o of obstacles) {
    const d = OBSTACLES[o.type];
    const bw = (d.box[2] - d.box[0]) * d.scale;
    const bh = (d.box[3] - d.box[1]) * d.scale;
    const ob = { l: o.x + bw * 0.16, r: o.x + bw * 0.84, t: GROUND - bh + bh * 0.12, b: GROUND };
    if (pb.r > ob.l && pb.l < ob.r && pb.b > ob.t && pb.t < ob.b) { gameOver(); break; }
  }
}

/* ---------- 畫面 ---------- */
function drawTiled(image, off) {
  const x = -Math.floor(off);
  ctx.drawImage(image, x, 0, W + 1, H);
  ctx.drawImage(image, x + W, 0, W + 1, H);
}

/* 地面：每隔一張左右翻轉，接縫處就會自然連起來 */
function drawGround(off) {
  const o = off % (2 * W);
  for (let i = 0; i < 3; i++) {
    const x = Math.floor(i * W - o);
    if (x > W || x + W < 0) continue;
    ctx.save();
    if (i % 2 === 1) { ctx.translate(x + W, 0); ctx.scale(-1, 1); ctx.drawImage(img.ground, 0, 0, W + 1, H); }
    else { ctx.drawImage(img.ground, x, 0, W + 1, H); }
    ctx.restore();
  }
}

function draw(now) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);

  drawTiled(img.far, farX);
  drawGround(bgX);

  // 障礙物
  for (const o of obstacles) {
    const d = OBSTACLES[o.type];
    const im = img.obs[o.type];
    const dw = im.width * d.scale, dh = im.height * d.scale;
    ctx.drawImage(im, o.x - d.box[0] * d.scale, GROUND - d.box[3] * d.scale, dw, dh);
  }

  // 角色
  const frames = img.chars[selected];
  let key = "run";
  if (player.air) {
    key = player.vy < -150 ? "jump_2" : player.vy < 250 ? "jump_3" : "jump_4";   // 上升 / 最高點附近 / 下降
  }
  const f = frames[key];
  const cw = CHAR_H * f.width / f.height;
  let bob = 0;
  if (!player.air && state !== "over") bob = Math.sin(now / 55) * 1.6;      // 在地上跑：輕微上下晃動
  const footY = GROUND + player.y;
  const dy = footY - CHAR_H * FOOT_RATIO[selected] + bob;
  if (state === "over") { ctx.save(); ctx.globalAlpha = 0.9; }
  ctx.drawImage(f, CHAR_X, dy, cw, CHAR_H);
  if (state === "over") ctx.restore();
}

/* ---------- 主迴圈 ---------- */
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  update(dt);
  draw(now);
  requestAnimationFrame(loop);
}

/* ---------- 啟動 ---------- */
startBtn.disabled = true;
startBtn.textContent = "LOADING...";
loadAll().then(() => {
  startBtn.disabled = false;
  startBtn.textContent = "START";
  requestAnimationFrame(loop);
}).catch(err => {
  startBtn.textContent = "圖片讀不到";
  console.error(err);
});