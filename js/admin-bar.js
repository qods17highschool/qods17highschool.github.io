// نوار مدیریت بالای سایت، مثل نوار وردپرس؛ فقط برای مدیر دیده می‌شود.
// دکمه «ویرایش زنده» را روشن کن تا متن‌ها و عکس‌های سایت را همان‌جا کلیک و ویرایش کنی.
(async () => {
  try {
    if (!window.db) return;
    const { data } = await window.db.auth.getSession();
    if (!data.session) return;
    const { data: profile } = await window.db.from("profiles")
      .select("role,full_name").eq("id", data.session.user.id).maybeSingle();
    if (profile?.role !== "admin") return;

    const count = async (table, filters = {}) => {
      let q = window.db.from(table).select("id", { count: "exact", head: true });
      for (const [c, v] of Object.entries(filters)) q = q.eq(c, v);
      const { count } = await q;
      return count || 0;
    };
    const [pendingComments, pendingProducts, pendingRequests] = await Promise.all([
      count("comments", { status: "pending" }).catch(() => 0),
      count("products", { status: "pending" }).catch(() => 0),
      count("seller_requests", { status: "pending" }).catch(() => 0)
    ]);
    const badge = n => n ? ` <b class="ab-badge">${n.toLocaleString("fa-IR")}</b>` : "";

    const bar = document.createElement("div");
    bar.className = "admin-bar";
    bar.innerHTML = `
      <a class="ab-brand" href="admin.html">🏪 بازارچه قدس</a>
      <a href="admin.html">داشبورد</a>
      <a href="admin.html#all-products">محصولات${badge(pendingProducts)}</a>
      <a href="admin.html#comments-panel">نظرات${badge(pendingComments)}</a>
      <a href="admin.html#seller-requests">درخواست فروشندگی${badge(pendingRequests)}</a>
      <a href="admin.html#all-orders">سفارش‌ها</a>
      <a href="admin.html#site-settings-admin">بنرها و متن‌ها</a>
      <span class="ab-spacer"></span>
      <label class="ab-edit-toggle" title="ویرایش زنده متن‌ها و عکس‌های همین صفحه">
        <span>✏️ ویرایش زنده</span>
        <input type="checkbox" id="live-edit-toggle"><span class="ab-switch"></span>
      </label>
      <a href="index.html">مشاهده سایت</a>
      <span class="ab-user">مدیر: ${escapeHtml(profile.full_name || "")}</span>`;
    document.body.prepend(bar);
    document.body.classList.add("has-admin-bar");

    const toggle = bar.querySelector("#live-edit-toggle");
    const setEditMode = on => {
      document.body.classList.toggle("live-edit", on);
      toggle.checked = on;
      localStorage.setItem("ghods_live_edit", on ? "1" : "0");
      if (on) toast("ویرایش زنده روشن شد؛ روی متن‌ها و عکس‌های بنر کلیک کن تا همان‌جا عوض شوند.", "success");
    };
    toggle.addEventListener("change", () => setEditMode(toggle.checked));
    if (localStorage.getItem("ghods_live_edit") === "1") setEditMode(true);

    const setPath = (obj, path, value) => {
      const parts = path.split(".");
      let node = obj;
      for (let i = 0; i < parts.length - 1; i++) node = node[parts[i]];
      node[parts[parts.length - 1]] = value;
    };
    const saveSetting = async (path, value) => {
      const settings = await window.loadSiteSettings();
      setPath(settings, path, value);
      const { error } = await window.db.from("site_settings")
        .upsert({ key: "homepage", value: settings, updated_at: new Date().toISOString() });
      if (error) throw error;
    };

    // ویرایش متن در همان‌جا، بدون تغییر چیدمان
    document.addEventListener("click", e => {
      if (!document.body.classList.contains("live-edit")) return;
      const textEl = e.target.closest("[data-edit-text],[data-edit-product]");
      const imgEl = e.target.closest("[data-edit-image]");
      if (!textEl && !imgEl) return;
      e.preventDefault(); e.stopPropagation();

      if (imgEl) {
        const choice = prompt("لینک عکس جدید را بگذار، یا خالی بگذار تا از گوشی/کامپیوتر آپلود کنی:", imgEl.src);
        const apply = async url => {
          try { await saveSetting(imgEl.dataset.editImage, url); imgEl.src = url; toast("عکس عوض شد.", "success"); }
          catch (err) { toast(err.message, "error"); }
        };
        if (choice === null) return;
        if (choice.trim()) { apply(choice.trim()); return; }
        const input = document.createElement("input");
        input.type = "file"; input.accept = "image/*";
        input.onchange = async () => {
          const file = input.files[0];
          if (!file) return;
          try {
            const path = `${data.session.user.id}/site-${Date.now()}-${file.name.replace(/[^\w.]+/g, "-")}`;
            const { error } = await window.db.storage.from("product-images").upload(path, file, { upsert: true });
            if (error) throw error;
            const { data: pub } = window.db.storage.from("product-images").getPublicUrl(path);
            apply(pub.publicUrl);
          } catch (err) { toast(err.message, "error"); }
        };
        input.click();
        return;
      }

      if (textEl.isContentEditable) return;
      const original = textEl.textContent;
      textEl.contentEditable = "true";
      textEl.focus();
      document.execCommand?.("selectAll", false, null);
      const finish = async save => {
        textEl.contentEditable = "false";
        const value = textEl.textContent.trim();
        if (!save || !value || value === original) { textEl.textContent = original; return; }
        try {
          if (textEl.dataset.editProduct) {
            const productId = new URLSearchParams(location.search).get("id");
            const { error } = await window.db.from("products")
              .update({ [textEl.dataset.editProduct]: value }).eq("id", productId);
            if (error) throw error;
          } else {
            await saveSetting(textEl.dataset.editText, value);
          }
          toast("ذخیره شد.", "success");
        } catch (err) { textEl.textContent = original; toast(err.message, "error"); }
      };
      textEl.addEventListener("blur", () => finish(true), { once: true });
      textEl.addEventListener("keydown", ev => {
        if (ev.key === "Enter") { ev.preventDefault(); textEl.blur(); }
        if (ev.key === "Escape") { textEl.textContent = original; textEl.blur(); }
      });
    }, true);
  } catch {}
})();
