// صفحه پلیر اختصاصی دوره: نوار قسمت‌ها سمت راست، پلیر بدون نمایش صفحه آپارات.
const courseId = new URLSearchParams(location.search).get("id");
const courseRoot = document.getElementById("course-root");
let episodes = [], currentEpisode = 0;

const formatDuration = seconds => {
  const s = Number(seconds || 0);
  if (!s) return "";
  const m = Math.floor(s / 60), r = s % 60;
  return `${m.toLocaleString("fa-IR")}:${String(r).padStart(2, "0").replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d])}`;
};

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
    episodes = Array.isArray(content.episodes) ? content.episodes : [];
    const files = Array.isArray(content.files) ? content.files : [];
    if (!episodes.length && !files.length) throw new Error("هنوز محتوایی برای این دوره ثبت نشده است.");

    courseRoot.innerHTML = `
      <div class="course-layout" id="course-layout">
        <aside class="course-sidebar" id="course-sidebar">
          <div class="course-sidebar-head"><b>قسمت‌های دوره</b><span>${episodes.length.toLocaleString("fa-IR")} قسمت</span></div>
          <div class="episode-list">${episodes.map((ep, i) => `
            <button class="episode-item" data-episode="${i}">
              ${ep.poster ? `<img src="${escapeHtml(ep.poster)}" alt="">` : `<span class="episode-thumb">${(i + 1).toLocaleString("fa-IR")}</span>`}
              <span class="episode-meta"><b>${escapeHtml(ep.title || `قسمت ${(i + 1).toLocaleString("fa-IR")}`)}</b>
              <small>قسمت ${(i + 1).toLocaleString("fa-IR")}${ep.duration ? " · " + formatDuration(ep.duration) : ""}</small></span>
            </button>`).join("") || "<p class='muted' style='padding:14px'>قسمت ویدیویی ندارد.</p>"}
          </div>
          ${files.length ? `<div class="course-files"><b>فایل‌های آموزشی</b>${files.map((f, i) =>
            `<button class="btn btn-light btn-small" data-file="${i}">دانلود ${escapeHtml(f.name)}</button>`).join("")}</div>` : ""}
        </aside>
        <section class="course-main">
          <div class="course-player">${episodes.length
            ? `<iframe id="course-frame" allowfullscreen allow="autoplay; fullscreen; picture-in-picture" title="پلیر دوره"></iframe>`
            : `<div class="empty-state">برای این دوره فقط فایل آموزشی ثبت شده است؛ از نوار کنار دانلود کن.</div>`}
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

    const play = index => {
      if (!episodes.length) return;
      currentEpisode = Math.min(Math.max(index, 0), episodes.length - 1);
      const ep = episodes[currentEpisode];
      document.getElementById("course-frame").src =
        `https://www.aparat.com/video/video/embed/videohash/${encodeURIComponent(ep.hash)}/vt/frame`;
      document.getElementById("episode-title").textContent =
        `قسمت ${(currentEpisode + 1).toLocaleString("fa-IR")}: ${ep.title || ""}`;
      document.querySelectorAll("[data-episode]").forEach((el, i) =>
        el.classList.toggle("active", i === currentEpisode));
      document.getElementById("prev-episode").disabled = currentEpisode === 0;
      document.getElementById("next-episode").disabled = currentEpisode === episodes.length - 1;
    };
    document.querySelectorAll("[data-episode]").forEach(el =>
      el.addEventListener("click", () => play(Number(el.dataset.episode))));
    document.getElementById("prev-episode")?.addEventListener("click", () => play(currentEpisode - 1));
    document.getElementById("next-episode")?.addEventListener("click", () => play(currentEpisode + 1));
    document.getElementById("toggle-sidebar")?.addEventListener("click", () =>
      document.getElementById("course-layout").classList.toggle("sidebar-closed"));
    document.querySelectorAll("[data-file]").forEach(el => el.addEventListener("click", async () => {
      const file = files[Number(el.dataset.file)];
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
