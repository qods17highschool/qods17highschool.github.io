// بنرها، عکس‌ها و متن‌های صفحه اصلی؛ مدیر از پنل مدیریت تغییرشان می‌دهد.
const SITE_IMAGE_BASE = "https://fxobfercrerjyozoqswb.supabase.co/storage/v1/object/public/product-images/1bd0a802-a4fd-4ca5-a6ad-03b54dcdea8e";
window.DEFAULT_SITE_SETTINGS = {
  banners: [
    { title: "پکیج‌های آموزشی جدید", subtitle: "برای همه رشته‌های هنرستان", image: `${SITE_IMAGE_BASE}/site-banner-packages.webp`, link_type: "category", link_value: "آموزشی و دیجیتال" },
    { title: "دوره آموزشی تولید محتوا با Premiere اضافه شد", subtitle: "از صفر تا ساخت ویدیوی حرفه‌ای", image: `${SITE_IMAGE_BASE}/site-banner-premiere.webp`, link_type: "category", link_value: "آموزشی و دیجیتال" },
    { title: "جزوه‌های جدید", subtitle: "با این جزوه‌ها در آزمون‌ها موفق شو", image: `${SITE_IMAGE_BASE}/site-banner-notes.webp`, link_type: "category", link_value: "آموزشی و دیجیتال" }
  ],
  side_banner: { title: "دوره‌های آموزشی هنرجویان", subtitle: "آموزش آنلاین", image: `${SITE_IMAGE_BASE}/site-banner-premiere.webp`, link_type: "category", link_value: "آموزشی و دیجیتال" },
  categories_image: `${SITE_IMAGE_BASE}/site-categories.webp`,
  seller_banner: { title: "محصولاتت رو توی بازارچه بفروش", subtitle: "هنرجو هستی؟", image: `${SITE_IMAGE_BASE}/site-seller-banner.webp` },
  topbar: "بازارچه مجازی هنرستان قدس · منطقه ۱۷ تهران",
  footer_about: "بستری برای معرفی توانمندی‌ها، عرضه محصولات و توسعه مهارت‌های کارآفرینی هنرجویان."
};

window.loadSiteSettings = async () => {
  try {
    const { data } = await requireDb().from("site_settings").select("value").eq("key", "homepage").maybeSingle();
    return { ...window.DEFAULT_SITE_SETTINGS, ...(data?.value || {}) };
  } catch { return window.DEFAULT_SITE_SETTINGS; }
};

window.bannerHref = banner => {
  if (banner.link_type === "product" && banner.link_value) return `product.html?id=${encodeURIComponent(banner.link_value)}`;
  if (banner.link_type === "url" && banner.link_value) return banner.link_value;
  return "#products";
};
window.bannerCategory = banner => banner.link_type === "category" ? banner.link_value : "";

async function applySiteSettings() {
  const settings = await window.loadSiteSettings();
  const topbar = document.getElementById("topbar-text");
  if (topbar && settings.topbar) { topbar.textContent = settings.topbar; topbar.dataset.editText = "topbar"; }
  const footer = document.getElementById("footer-about");
  if (footer && settings.footer_about) { footer.textContent = settings.footer_about; footer.dataset.editText = "footer_about"; }
  if (settings.categories_image)
    document.documentElement.style.setProperty("--categories-img", `url("${settings.categories_image}")`);

  const slider = document.getElementById("banner-slider");
  if (slider && settings.banners?.length) {
    slider.innerHTML = settings.banners.map((banner, i) => `
      <a class="hero-slide ${i === 0 ? "active" : ""}" href="${escapeHtml(window.bannerHref(banner))}"
         ${window.bannerCategory(banner) ? `data-category-link="${escapeHtml(window.bannerCategory(banner))}"` : ""}>
        <img data-edit-image="banners.${i}.image" src="${escapeHtml(banner.image)}" alt="${escapeHtml(banner.title)}">
        <span class="hero-copy"><small data-edit-text="banners.${i}.subtitle">${escapeHtml(banner.subtitle || "")}</small><b data-edit-text="banners.${i}.title">${escapeHtml(banner.title)}</b><span>مشاهده ←</span></span>
      </a>`).join("") +
      `<div class="slider-dots">${settings.banners.map((_, i) =>
        `<button data-slide="${i}" class="${i === 0 ? "active" : ""}" aria-label="بنر ${(i + 1).toLocaleString("fa-IR")}"></button>`).join("")}</div>`;
    let current = 0;
    const show = index => {
      current = (index + settings.banners.length) % settings.banners.length;
      slider.querySelectorAll(".hero-slide").forEach((el, i) => el.classList.toggle("active", i === current));
      slider.querySelectorAll("[data-slide]").forEach((el, i) => el.classList.toggle("active", i === current));
    };
    slider.querySelectorAll("[data-slide]").forEach(el =>
      el.addEventListener("click", e => { e.preventDefault(); show(Number(el.dataset.slide)); }));
    setInterval(() => show(current + 1), 5000);
  }

  const side = document.getElementById("side-banner");
  if (side && settings.side_banner) {
    side.href = window.bannerHref(settings.side_banner);
    if (window.bannerCategory(settings.side_banner)) side.dataset.categoryLink = window.bannerCategory(settings.side_banner);
    side.innerHTML = `<img data-edit-image="side_banner.image" src="${escapeHtml(settings.side_banner.image)}" alt="${escapeHtml(settings.side_banner.title)}">
      <span class="hero-copy"><small data-edit-text="side_banner.subtitle">${escapeHtml(settings.side_banner.subtitle || "")}</small><b data-edit-text="side_banner.title">${escapeHtml(settings.side_banner.title)}</b></span>`;
  }

  const seller = document.getElementById("seller-banner");
  if (seller && settings.seller_banner) {
    seller.innerHTML = `<img data-edit-image="seller_banner.image" src="${escapeHtml(settings.seller_banner.image)}" alt="${escapeHtml(settings.seller_banner.title)}">
      <span class="hero-copy"><small data-edit-text="seller_banner.subtitle">${escapeHtml(settings.seller_banner.subtitle || "")}</small><b data-edit-text="seller_banner.title">${escapeHtml(settings.seller_banner.title)}</b><span>شروع فروشندگی ←</span></span>`;
  }

  document.querySelectorAll("[data-category-link]").forEach(a => a.addEventListener("click", () => {
    const filter = document.getElementById("category-filter");
    if (filter) { filter.value = a.dataset.categoryLink; filter.dispatchEvent(new Event("change")); }
  }));
}
if (document.getElementById("banner-slider") || document.getElementById("topbar-text")) applySiteSettings();
