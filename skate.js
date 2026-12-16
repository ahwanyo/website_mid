/* =========================================
   首頁：滑板沿著綠色波浪來回滑動
   需要：images/skateboard.png
   ========================================= */
(function () {
  const hero = document.querySelector(".hero");
  const blob = hero && hero.querySelector(".hero__blob");
  const path = blob && blob.querySelector("path");
  if (!path) return;

  /* ---- 可以調的數字 ---- */
  const BOARD_W_DESKTOP = 130;   // 電腦版滑板寬度 (px)
  const BOARD_W_MOBILE  = 80;    // 手機版滑板寬度 (px)
  const SECONDS_ONE_WAY = 7;     // 單程幾秒
  const SINK = 4;                // 往下沉幾 px（輪子貼緊線條）
  /* ---------------------- */

  // 只取波浪「上緣」那段曲線（到 L360,120 之前）
  const d = path.getAttribute("d").split("L")[0];
  const ns = "http://www.w3.org/2000/svg";
  const curve = document.createElementNS(ns, "path");
  curve.setAttribute("d", d);
  const total = curve.getTotalLength();
  const vb = blob.viewBox.baseVal;

  const board = document.createElement("img");
  board.src = "images/skateboard.png";
  board.alt = "";
  board.setAttribute("aria-hidden", "true");
  Object.assign(board.style, {
    position: "absolute", left: "0", top: "0",
    transformOrigin: "50% 100%", pointerEvents: "none",
    zIndex: "2", willChange: "transform"
  });
  hero.insertBefore(board, hero.querySelector(".hero__logo"));  // 在 logo 後面

  // 把 SVG 座標換成畫面座標
  function toScreen(p, box, hbox) {
    return {
      x: box.left - hbox.left + (p.x / vb.width) * box.width,
      y: box.top - hbox.top + (p.y / vb.height) * box.height
    };
  }

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let start = null;

  function frame(now) {
    if (start === null) start = now;
    const box = blob.getBoundingClientRect();
    const hbox = hero.getBoundingClientRect();
    const w = window.innerWidth >= 768 ? BOARD_W_DESKTOP : BOARD_W_MOBILE;
    board.style.width = w + "px";

    // 0→1→0 來回，兩端慢、中間快
    const cycle = (reduce ? 0 : (now - start) / 1000) / SECONDS_ONE_WAY;
    const ph = cycle % 2;
    const lin = ph < 1 ? ph : 2 - ph;
    const dir = ph < 1 ? 1 : -1;
    const t = 0.5 - 0.5 * Math.cos(Math.PI * lin);

    const L = t * total;
    const a = toScreen(curve.getPointAtLength(Math.max(0, L - 2)), box, hbox);
    const b = toScreen(curve.getPointAtLength(Math.min(total, L + 2)), box, hbox);
    const p = toScreen(curve.getPointAtLength(L), box, hbox);

    let ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;  // 斜率角度
    const flip = dir === 1 ? 1 : -1;                              // 回程反向
    const bump = reduce ? 0 : Math.abs(Math.sin(now / 90)) * 1.5; // 輕微震動
    board.style.transform =
      "translate(" + (p.x - w / 2) + "px," + (p.y + SINK - bump) + "px) " +
      "translateY(-100%) rotate(" + ang + "deg) scaleX(" + flip + ")";

    if (!reduce) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (reduce) window.addEventListener("resize", () => requestAnimationFrame(frame));
})();
