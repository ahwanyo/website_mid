/* =========================================
   每一頁進來自動播音樂
   - 首頁：固定播黑膠的第一首
   - 音樂頁：隨機一張專輯，黑膠轉起來
   - 其他頁（成員、入坑指南、遊戲）：隨機一首，播完再隨機下一首
   瀏覽器有時會擋「自動播放」，擋住的話，會在你第一次點畫面時開始播
   ========================================= */
(function () {
  /* ---- 可以調的數字 ---- */
  const TRACKS = [                    // 隨機播放的歌（路徑要跟你的 audio 資料夾一致）
    "audio/1.mp3", "audio/2.mp3", "audio/3.mp3", "audio/4.mp3", "audio/5.mp3",
    "audio/6.mp3", "audio/7.mp3", "audio/8.mp3", "audio/5-1.mp3", "audio/5-2.mp3"
  ];
  const VOLUME = 0.7;                 // 音量 0 ~ 1
  /* ---------------------- */

  const rand = n => Math.floor(Math.random() * n);

  // 嘗試播放；被擋就等第一次互動
  // skip：點到這些控制鈕時不要由我們接手（讓原本的按鈕自己處理）
  function tryPlay(playFn, skipSelector) {
    let result;
    try { result = playFn(); } catch (e) { result = Promise.reject(e); }
    Promise.resolve(result).catch(function () {
      const events = ["pointerdown", "keydown", "touchend"];
      function onFirst(e) {
        if (e.type === "keydown" && ["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
        events.forEach(ev => document.removeEventListener(ev, onFirst, true));
        if (skipSelector && e.target.closest && e.target.closest(skipSelector)) return;
        try { Promise.resolve(playFn()).catch(function () {}); } catch (err) {}
      }
      events.forEach(ev => document.addEventListener(ev, onFirst, true));
    });
  }

  /* ---------- 首頁：黑膠第一首 ---------- */
  const vinyl = document.querySelector(".vinyl");
  const homeAudio = document.querySelector(".music__audio");
  if (vinyl && homeAudio) {
    homeAudio.volume = VOLUME;
    tryPlay(function () {
      const p = homeAudio.play();
      return Promise.resolve(p).then(function () { vinyl.classList.add("is-playing"); });
    }, ".vinyl__play, .music__arrow");

    // 左右切歌之後，新的那首也自動播（這個監聽比原本的晚註冊，所以會在換歌之後才執行）
    document.querySelectorAll(".music__arrow").forEach(function (btn) {
      btn.addEventListener("click", function () {
        homeAudio.volume = VOLUME;
        const p = homeAudio.play();
        Promise.resolve(p).then(function () { vinyl.classList.add("is-playing"); }).catch(function () {});
      });
    });
    return;
  }

  /* ---------- 音樂頁：隨機專輯 ---------- */
  const discAudio = document.querySelector(".disc-audio");
  if (discAudio && typeof goTo === "function" && typeof setPlaying === "function" && typeof albums !== "undefined") {
    discAudio.volume = VOLUME;
    goTo(rand(albums.length));

    // 之後每次換專輯（箭頭、點旁邊的唱片、手機滑動）都自動播新的那張
    const origGoTo = goTo;
    window.goTo = function (i) {
      origGoTo(i);
      discAudio.volume = VOLUME;
      setPlaying(true);
    };

    tryPlay(function () {
      return discAudio.play().then(function () { setPlaying(true); });
    }, ".disc-arrow, .disc-play, .disc");
    return;
  }

  /* ---------- 其他頁：隨機一首，播完換下一首 ---------- */
  const bgm = new Audio();
  bgm.volume = VOLUME;
  let last = -1;
  function pick() {
    let i;
    do { i = rand(TRACKS.length); } while (TRACKS.length > 1 && i === last);
    last = i;
    bgm.src = TRACKS[i];
  }
  bgm.addEventListener("ended", function () { pick(); bgm.play().catch(function () {}); });
  bgm.addEventListener("error", function () {   // 某首找不到就換一首
    if (TRACKS.length > 1) { pick(); bgm.play().catch(function () {}); }
  });
  pick();

  // 入坑指南（或影片彈出視窗）開始播影片 → 背景音樂先暫停；影片收掉再接著播
  const videoBoxes = document.querySelectorAll("#player, .video-modal__frame");
  const videoPlaying = function () {
    return Array.prototype.some.call(videoBoxes, function (box) { return box.querySelector("iframe"); });
  };
  let pausedByVideo = false;
  videoBoxes.forEach(function (box) {
    new MutationObserver(function () {
      if (videoPlaying()) {
        if (!bgm.paused) { bgm.pause(); pausedByVideo = true; }
      } else if (pausedByVideo) {
        pausedByVideo = false;
        bgm.play().catch(function () {});
      }
    }).observe(box, { childList: true, subtree: true });
  });

  tryPlay(function () { return videoPlaying() ? Promise.resolve() : bgm.play(); });
})();