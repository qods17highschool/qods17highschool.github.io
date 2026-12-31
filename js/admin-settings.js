// ویرایش بنرها، عکس‌ها و متن‌های سایت توسط مدیر.
const settingsRoot = document.getElementById("site-settings-admin");
const CATEGORIES = ["هنری و دست‌ساز", "معماری", "پوشاک و دوخت", "آموزشی و دیجیتال", "سایر"];
let siteSettings = null, adminProducts = [];

function bannerFields(prefix, banner, title) {
  return `<fieldset style="border:1px solid #eee;border-radius:14px;padding:14px;display:grid;gap:10px">
    <legend><b>${title}</b></legend>
    <img src="${escapeHtml(banner.image || "")}" alt="" style="width:100%;height:130px;object-fit:cover;border-radius:10px;background:#fafafa">
    <label>عنوان بنر<input class="field" name="${prefix}-title" value="${escapeHtml(banner.title || "")}"></label>
    <label>زیرعنوان<input class="field" name="${prefix}-subtitle" value="${escapeHtml(banner.subtitle || "")}"></label>
    <label>عکس بنر (آپلود عکس جدید)<input class="field" type="file" accept="image/*" name="${prefix}-image-file"></label>
    <label>یا آدرس عکس<input class="field" dir="ltr" name="${prefix}-image" value="${escapeHtml(banner.image || "")}"></label>
    <label>بنر به کجا لینک شود؟
      <select class="field" name="${prefix}-link-type">
        <option value="category" ${banner.link_type === "category" ? "selected" : ""}>یک دسته‌بندی</option>
        <option value="product" ${banner.link_type === "product" ? "selected" : ""}>یک محصول</option>
        <option value="url" ${banner.link_type === "url" ? "selected" : ""}>یک آدرس دلخواه</option>
        <option value="none" ${banner.link_type === "none" ? "selected" : ""}>بدون لینک خاص</option>
      </select></label>
    <label>دسته‌بندی مقصد<select class="field" name="${prefix}-link-category">
      ${CATEGORIES.map(c => `<option ${banner.link_value === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
    <label>محصول مقصد<select class="field" name="${prefix}-link-product">
      <option value="">— انتخاب محصول —</option>
      ${adminProducts.map(p => `<option value="${p.id}" ${banner.link_value === p.id ? "selected" : ""}>${escapeHtml(p.title)}</option>`).join("")}
    </select></label>
    <label>آدرس دلخواه<input class="field" dir="ltr" name="${prefix}-link-url" value="${banner.link_type === "url" ? escapeHtml(banner.link_value || "") : ""}" placeholder="https://…"></label>
  </fieldset>`;
}

async function initSiteSettingsAdmin() {
  if (!settingsRoot) return;
  try {
    const user = await getSessionUser(), profile = await getProfile(user.id);
    if (profile.role !== "admin") return;
    siteSettings = await window.loadSiteSettings();
    const { data } = await requireDb().from("products").select("id,title,status").order("created_at", { ascending: false }).limit(200);
    adminProducts = data || [];
    settingsRoot.innerHTML = `<form id="site-settings-form" class="form-stack">
      ${siteSettings.banners.map((b, i) => bannerFields(`banner${i}`, b, `بنر ${(i + 1).toLocaleString("fa-IR")}`)).join("")}
      ${bannerFields("side", siteSettings.side_banner, "بنر کناری")}
      <fieldset style="border:1px solid #eee;border-radius:14px;padding:14px;display:grid;gap:10px">
        <legend><b>بنر فروشندگی و عکس دسته‌بندی‌ها</b></legend>
        <label>عنوان بنر فروشندگی<input class="field" name="seller-title" value="${escapeHtml(siteSettings.seller_banner.title || "")}"></label>
        <label>زیرعنوان بنر فروشندگی<input class="field" name="seller-subtitle" value="${escapeHtml(siteSettings.seller_banner.subtitle || "")}"></label>
        <label>عکس بنر فروشندگی (آپلود)<input class="field" type="file" accept="image/*" name="seller-image-file"></label>
        <label>یا آدرس عکس بنر فروشندگی<input class="field" dir="ltr" name="seller-image" value="${escapeHtml(siteSettings.seller_banner.image || "")}"></label>
        <label>عکس دسته‌بندی‌ها ـ یک عکس چهارقسمتی (آپلود)<input class="field" type="file" accept="image/*" name="categories-image-file"></label>
        <label>یا آدرس عکس دسته‌بندی‌ها<input class="field" dir="ltr" name="categories-image" value="${escapeHtml(siteSettings.categories_image || "")}"></label>
      </fieldset>
      <fieldset style="border:1px solid #eee;border-radius:14px;padding:14px;display:grid;gap:10px">
        <legend><b>متن‌های سایت</b></legend>
        <label>متن نوار بالای سایت<input class="field" name="topbar" value="${escapeHtml(siteSettings.topbar || "")}"></label>
        <label>متن درباره بازارچه در فوتر<textarea class="field" name="footer-about" rows="2">${escapeHtml(siteSettings.footer_about || "")}</textarea></label>
      </fieldset>
      <button class="btn btn-primary">ذخیره تغییرات سایت</button>
    </form>`;
    document.getElementById("site-settings-form").addEventListener("submit", saveSiteSettings);
  } catch (e) {
    settingsRoot.innerHTML = `<p class="muted">${escapeHtml(e.message)}</p>`;
  }
}

async function uploadSiteImage(file, userId) {
  if (!file || !file.size) return null;
  if (!file.type.startsWith("image/")) throw new Error("فقط فایل تصویری مجاز است.");
  if (file.size > 5 * 1024 * 1024) throw new Error("حجم عکس باید کمتر از ۵ مگابایت باشد.");
  const ext = (file.name.split(".").pop() || "webp").replace(/[^a-z0-9]/gi, "");
  const path = `${userId}/site-${crypto.randomUUID()}.${ext}`;
  const { error } = await requireDb().storage.from("product-images").upload(path, file, { upsert: false });
  if (error) throw error;
  return requireDb().storage.from("product-images").getPublicUrl(path).data.publicUrl;
}

async function readBanner(form, prefix, userId) {
  const uploaded = await uploadSiteImage(form.elements[`${prefix}-image-file`].files[0], userId);
  const linkType = form.elements[`${prefix}-link-type`].value;
  const linkValue = linkType === "category" ? form.elements[`${prefix}-link-category`].value
    : linkType === "product" ? form.elements[`${prefix}-link-product`].value
    : linkType === "url" ? form.elements[`${prefix}-link-url`].value.trim() : "";
  return {
    title: form.elements[`${prefix}-title`].value.trim(),
    subtitle: form.elements[`${prefix}-subtitle`].value.trim(),
    image: uploaded || form.elements[`${prefix}-image`].value.trim(),
    link_type: linkType, link_value: linkValue
  };
}

async function saveSiteSettings(e) {
  e.preventDefault();
  const form = e.currentTarget;
  try {
    const user = await getSessionUser();
    const banners = [];
    for (let i = 0; i < siteSettings.banners.length; i++) banners.push(await readBanner(form, `banner${i}`, user.id));
    const value = {
      banners,
      side_banner: await readBanner(form, "side", user.id),
      seller_banner: {
        title: form.elements["seller-title"].value.trim(),
        subtitle: form.elements["seller-subtitle"].value.trim(),
        image: await uploadSiteImage(form.elements["seller-image-file"].files[0], user.id) || form.elements["seller-image"].value.trim()
      },
      categories_image: await uploadSiteImage(form.elements["categories-image-file"].files[0], user.id) || form.elements["categories-image"].value.trim(),
      topbar: form.elements["topbar"].value.trim(),
      footer_about: form.elements["footer-about"].value.trim()
    };
    const { error } = await requireDb().from("site_settings")
      .upsert({ key: "homepage", value, updated_at: new Date().toISOString() });
    if (error) throw error;
    siteSettings = value;
    toast("بنرها و متن‌های سایت ذخیره شد؛ صفحه اصلی را رفرش کن.", "success");
    initSiteSettingsAdmin();
  } catch (err) { toast(err.message, "error"); }
}
initSiteSettingsAdmin();
