/* =========================================
   選角畫面的 3D 檢視器 — select3d.js
   用 three.js 顯示 game/models/ 裡的 .glb 角色模型：
   自動慢慢旋轉，也可以用滑鼠 / 手指拖曳轉動。
   讀不到時，會繼續顯示 2D 圖片（不會壞掉）。
   ========================================= */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const MODEL_FILES = { A: "game/models/A.glb", B: "game/models/B.glb", C: "game/models/C.glb" };
const MODEL_SIZE = 2.0;            // 模型縮放後的最大尺寸（越大角色在畫面中越大）
const SPIN_SPEED = 0.9;            // 自動旋轉速度（弧度/秒）

const viewer = document.getElementById("viewer");
const fallback = document.getElementById("viewerFallback");
const selectScreen = document.getElementById("selectScreen");

try {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.className = "viewer__canvas";
  viewer.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(3, 5, 4);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0.05, 3.7);
  camera.lookAt(0, 0, 0);

  const pivot = new THREE.Group();           // 轉動的是這個群組
  scene.add(pivot);

  const models = {};                         // 已載入的模型
  const loading = {};
  let current = document.documentElement.dataset.char || "A";

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  function loadModel(key) {
    if (models[key]) return Promise.resolve(models[key]);
    if (loading[key]) return loading[key];
    loading[key] = new Promise((resolve, reject) => {
      loader.load(MODEL_FILES[key], gltf => {
        const m = gltf.scene;
        const box = new THREE.Box3().setFromObject(m);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const s = MODEL_SIZE / Math.max(size.x, size.y, size.z);
        m.scale.setScalar(s);
        m.position.set(-center.x * s, -center.y * s, -center.z * s);   // 置中
        const holder = new THREE.Group();
        holder.add(m);
        holder.visible = false;
        pivot.add(holder);
        models[key] = holder;
        resolve(holder);
      }, undefined, reject);
    });
    return loading[key];
  }

  function show(key) {
    current = key;
    Object.values(models).forEach(h => (h.visible = false));
    if (models[key]) {
      models[key].visible = true;
      viewer.classList.add("is-3d");              // 隱藏 2D 圖片
    } else {
      viewer.classList.remove("is-3d");           // 還沒載入完：先顯示 2D 圖片
      loadModel(key).then(() => { if (current === key) show(key); })
        .catch(err => console.warn("3D 模型讀取失敗：", key, err));
    }
  }

  // 先載入選到的，再把其他的在背景載好
  show(current);
  ["A", "B", "C"].filter(k => k !== current).forEach((k, i) =>
    setTimeout(() => loadModel(k).catch(() => {}), 800 + i * 600));

  window.addEventListener("kf-char", e => show(e.detail));

  /* ---------- 拖曳轉動 ---------- */
  let dragging = false, lastX = 0, vel = 0;
  viewer.addEventListener("pointerdown", e => {
    dragging = true; lastX = e.clientX; vel = 0;
    viewer.setPointerCapture(e.pointerId);
  });
  viewer.addEventListener("pointermove", e => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    pivot.rotation.y += dx * 0.012;
    vel = dx;
  });
  const endDrag = () => { dragging = false; };
  viewer.addEventListener("pointerup", endDrag);
  viewer.addEventListener("pointercancel", endDrag);

  /* ---------- 尺寸 ---------- */
  function resize() {
    const w = viewer.clientWidth, h = viewer.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(viewer);
  resize();

  /* ---------- 繪製（選角畫面看得到的時候才畫，省電） ---------- */
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!selectScreen.hidden) {
      if (!dragging) pivot.rotation.y += SPIN_SPEED * dt;
      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
} catch (err) {
  console.warn("3D 檢視器無法啟動，改用 2D 圖片：", err);
}
