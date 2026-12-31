// صفحه پلیر اختصاصی دوره: نوار قسمت‌ها سمت راست.
// قسمت‌های آپارات با پلیر آپارات، ویدیوهای آپلودی و لینک مستقیم با پلیر اختصاصی سایت پخش می‌شوند.
const courseId = new URLSearchParams(location.search).get("id");
const courseRoot = document.getElementById("course-root");
let episodes = [], currentEpisode = 0;

const formatDuration = seconds => {
  const s = Math.floor(Number(seconds || 0));
  if (!s && seconds !== 0) return "";
  const m = Math.floor(s / 60), r = s % 60;
  const fa = n => String(n).padStart(2, "0").replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
  return `${m.toLocaleString("fa-IR")}:${fa(r)}`;
};
const isVideoFile = name => /\.(mp4|webm|mov|m4v)$/i.test(name || "");

async function loadCourse() {
  try {
    if (!courseId) throw new Error("شناسه دوره مشخص نیست.");
    await getSessionUser();
    const [{ data: product, error: productError }, { data: content, error: contentError }] = await Promise.all([
      requireDb().from("products").select("id,title,description").eq("id", courseId).single(),
      requireDb().from("product_digital_contents").select("*").eq("product_id", courseId).maybeSingle()
    ]);
    if (productError) throw productError;
    if (contentError) throw contentError;
    if (!content) throw new Error("برای دیدن این دوره باید اول آن را بخری و سفارشت توسط مدیر تأیید شود.");
    document.getElementById("course-title").textContent = product.title;
    document.getElementById("course-subtitle").textContent = product.description || "";
    const files = Array.isArray(content.files) ? content.files : [];
    episodes = [
      ...(Array.isArray(content.episodes) ? content.episodes : []),
      ...files.filter(f => isVideoFile(f.name)).map(f => ({ type: "file", title: f.name.replace(/\.[^.]+$/, ""), path: f.path, duration: 0, poster: "" }))
    ];
    const downloadFiles = files.filter(f => !isVideoFile(f.name));
    if (!episodes.length && !downloadFiles.length) throw new Error("هنوز محتوایی برای این دوره ثبت نشده است.");

    courseRoot.innerHTML = `
      <div class="course-layout" id="course-layout">
        <aside class="course-sidebar" id="course-sidebar">
          <div class="course-sidebar-head"><b>قسمت‌های دوره</b><span>${episodes.length.toLocaleString("fa-IR")} قسمت</span></div>
          <div class="episode-list">${episodes.map((ep, i) => `
            <button class="episode-item" data-episode="${i}">
              ${ep.poster ? `<img src="${escapeHtml(ep.poster)}" alt="">` : `<span class="episode-thumb">▶</span>`}
              <span class="episode-meta"><b>${escapeHtml(ep.title || `قسمت ${(i + 1).toLocaleString("fa-IR")}`)}</b>
              <small>قسمت ${(i + 1).toLocaleString("fa-IR")}${ep.duration ? " · " + formatDuration(ep.duration) : ""}</small></span>
            </button>`).join("") || "<p class='muted' style='padding:14px'>قسمت ویدیویی ندارد.</p>"}
          </div>
          ${downloadFiles.length ? `<div class="course-files"><b>فایل‌های آموزشی</b>${downloadFiles.map((f, i) =>
            `<button class="btn btn-light btn-small" data-file="${i}">دانلود ${escapeHtml(f.name)}</button>`).join("")}</div>` : ""}
        </aside>
        <section class="course-main">
          <div class="course-player" id="player-box">
            <iframe id="course-frame" allowfullscreen allow="autoplay; fullscreen; picture-in-picture" title="پلیر دوره" hidden></iframe>
            <div class="custom-player" id="custom-player" hidden>
              <video id="course-video" playsinline preload="metadata"></video>
              <button class="big-play" id="big-play" aria-label="پخش">▶</button>
              <div class="player-controls">
                <input type="range" id="seek" min="0" max="1000" value="0" aria-label="نوار پخش">
                <div class="player-buttons">
                  <button id="play-toggle" aria-label="پخش یا توقف">▶</button>
                  <button id="back10" aria-label="ده ثانیه عقب">⏪</button>
                  <button id="forward10" aria-label="ده ثانیه جلو">⏩</button>
                  <span class="player-time"><span id="current-time">۰:۰۰</span> / <span id="total-time">۰:۰۰</span></span>
                  <span style="margin-inline-start:auto;display:flex;gap:6px;align-items:center">
                    <select id="speed" aria-label="سرعت پخش">
                      <option value="0.5">۰٫۵×</option><option value="0.75">۰٫۷۵×</option>
                      <option value="1" selected>۱×</option><option value="1.25">۱٫۲۵×</option>
                      <option value="1.5">۱٫۵×</option><option value="2">۲×</option>
                    </select>
                    <button id="mute" aria-label="صدا">🔊</button>
                    <button id="pip" aria-label="تصویر در تصویر">🗔</button>
                    <button id="fullscreen" aria-label="تمام‌صفحه">⛶</button>
                  </span>
                </div>
              </div>
            </div>
            ${episodes.length ? "" : `<div class="empty-state">برای این دوره فقط فایل آموزشی ثبت شده است؛ از نوار کنار دانلود کن.</div>`}
          </div>
          <div class="course-controls">
            <button class="btn btn-light btn-small" id="toggle-sidebar">نوار قسمت‌ها</button>
            <b id="episode-title"></b>
            <span style="margin-inline-start:auto;display:flex;gap:8px">
              <button class="btn btn-light btn-small" id="prev-episode">قسمت قبلی</button>
              <button class="btn btn-primary btn-small" id="next-episode">قسمت بعدی</button>
            </span>
          </div>
        </section>
      </div>`;

    const frame = document.getElementById("course-frame");
    const custom = document.getElementById("custom-player");
    const video = document.getElementById("course-video");
    const seek = document.getElementById("seek");
    const playToggle = document.getElementById("play-toggle");
    const bigPlay = document.getElementById("big-play");

    const syncPlayUI = () => {
      const playing = !video.paused && !video.ended;
      playToggle.textContent = playing ? "⏸" : "▶";
      bigPlay.hidden = playing;
    };
    const togglePlay = () => video.paused ? video.play() : video.pause();
    playToggle.addEventListener("click", togglePlay);
    bigPlay.addEventListener("click", togglePlay);
    video.addEventListener("click", togglePlay);
    video.addEventListener("play", syncPlayUI);
    video.addEventListener("pause", syncPlayUI);
    video.addEventListener("ended", () => { syncPlayUI(); if (currentEpisode < episodes.length - 1) play(currentEpisode + 1); });
    video.addEventListener("loadedmetadata", () => {
      document.getElementById("total-time").textContent = formatDuration(video.duration);
    });
    video.addEventListener("timeupdate", () => {
      if (video.duration) seek.value = Math.round(video.currentTime / video.duration * 1000);
      document.getElementById("current-time").textContent = formatDuration(video.currentTime);
    });
    seek.addEventListener("input", () => { if (video.duration) video.currentTime = seek.value / 1000 * video.duration; });
    document.getElementById("back10").addEventListener("click", () => video.currentTime = Math.max(0, video.currentTime - 10));
    document.getElementById("forward10").addEventListener("click", () => video.currentTime = Math.min(video.duration || 0, video.currentTime + 10));
    document.getElementById("speed").addEventListener("change", e => video.playbackRate = Number(e.target.value));
    document.getElementById("mute").addEventListener("click", e => {
      video.muted = !video.muted;
      e.currentTarget.textContent = video.muted ? "🔇" : "🔊";
    });
    document.getElementById("fullscreen").addEventListener("click", () => {
      const box = document.getElementById("player-box");
      document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen?.();
    });
    document.getElementById("pip").addEventListener("click", async () => {
      try { document.pictureInPictureElement ? await document.exitPictureInPicture() : await video.requestPictureInPicture(); }
      catch { toast("تصویر در تصویر در این مرورگر پشتیبانی نمی‌شود.", "error"); }
    });
    document.addEventListener("keydown", e => {
      if (custom.hidden || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if (e.code === "Space") { e.preventDefault(); togglePlay(); }
      if (e.code === "ArrowLeft") video.currentTime += 10;
      if (e.code === "ArrowRight") video.currentTime -= 10;
    });

    async function play(index) {
      if (!episodes.length) return;
      currentEpisode = Math.min(Math.max(index, 0), episodes.length - 1);
      const ep = episodes[currentEpisode];
      document.getElementById("episode-title").textContent =
        `قسمت ${(currentEpisode + 1).toLocaleString("fa-IR")}: ${ep.title || ""}`;
      document.querySelectorAll("[data-episode]").forEach((el, i) =>
        el.classList.toggle("active", i === currentEpisode));
      document.getElementById("prev-episode").disabled = currentEpisode === 0;
      document.getElementById("next-episode").disabled = currentEpisode === episodes.length - 1;

      if (ep.type === "direct" || ep.type === "file") {
        frame.hidden = true; frame.src = "about:blank";
        custom.hidden = false;
        let src = ep.url;
        if (ep.type === "file") {
          const { data, error } = await requireDb().storage.from("product-files").createSignedUrl(ep.path, 3600);
          if (error) { toast(error.message, "error"); return; }
          src = data.signedUrl;
        }
        if (video.src !== src) { video.src = src; video.load(); }
        seek.value = 0;
        document.getElementById("current-time").textContent = "۰:۰۰";
        syncPlayUI();
      } else {
        video.pause(); video.removeAttribute("src"); video.load();
        custom.hidden = true;
        frame.hidden = false;
        frame.src = `https://www.aparat.com/video/video/embed/videohash/${encodeURIComponent(ep.hash)}/vt/frame`;
      }
    }
    document.querySelectorAll("[data-episode]").forEach(el =>
      el.addEventListener("click", () => play(Number(el.dataset.episode))));
    document.getElementById("prev-episode")?.addEventListener("click", () => play(currentEpisode - 1));
    document.getElementById("next-episode")?.addEventListener("click", () => play(currentEpisode + 1));
    document.getElementById("toggle-sidebar")?.addEventListener("click", () =>
      document.getElementById("course-layout").classList.toggle("sidebar-closed"));
    document.querySelectorAll("[data-file]").forEach(el => el.addEventListener("click", async () => {
      const file = downloadFiles[Number(el.dataset.file)];
      const { data, error } = await requireDb().storage.from("product-files")
        .createSignedUrl(file.path, 3600, { download: file.name });
      if (error) { toast(error.message, "error"); return; }
      window.open(data.signedUrl, "_blank");
    }));
    play(0);
  } catch (e) {
    courseRoot.innerHTML = `<div class="empty-state">${escapeHtml(e.message)} <a href="auth.html">ورود</a></div>`;
  }
}
loadCourse();
