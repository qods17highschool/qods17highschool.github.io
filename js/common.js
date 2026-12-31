document.addEventListener("DOMContentLoaded", async () => {
  // منوی پایین موبایل، مثل اپ‌های فروشگاهی
  const page = location.pathname.split("/").pop() || "index.html";
  const nav = document.createElement("nav");
  nav.className = "mobile-bottom-nav";
  nav.innerHTML = [
    ["index.html", "⌂", "خانه"],
    ["index.html#products", "▦", "محصولات"],
    ["cart.html", "🛒", "سبد خرید <b data-cart-count>۰</b>"],
    ["account.html", "👤", "حساب من"]
  ].map(([href, icon, label]) =>
    `<a href="${href}" class="${page === href.split("#")[0] && !href.includes("#") ? "active" : ""}"><span>${icon}</span>${label}</a>`).join("");
  document.body.appendChild(nav);
  const menu = document.querySelector("[data-menu-toggle]");
  menu?.addEventListener("click", () => document.querySelector(".nav-links")?.classList.toggle("open"));
  window.updateCartBadge = (animate = false) => {
    let total = 0;
    try { total = JSON.parse(localStorage.getItem("ghods_cart") || "[]")
      .reduce((n, x) => n + Number(x.quantity || 0), 0); } catch {}
    document.querySelectorAll("[data-cart-count]").forEach(el => {
      el.textContent = total.toLocaleString("fa-IR");
      el.classList.toggle("cart-badge", total > 0);
      if (animate) { el.classList.remove("cart-pop"); void el.offsetWidth; el.classList.add("cart-pop"); }
    });
  };
  window.updateCartBadge();
  const authLink = document.querySelector("[data-auth-link]");
  if (window.db) {
    const { data } = await window.db.auth.getSession();
    if (data.session) {
      if (authLink) {
        authLink.textContent = "حساب کاربری";
        authLink.href = "account.html";
      }
      const { data: profile } = await window.db.from("profiles")
        .select("role").eq("id", data.session.user.id).maybeSingle();
      if (profile?.role === "admin") {
        // مدیر پنل کاربری و لینک مدیریت جدا ندارد؛ از نوار مدیریت بالای سایت می‌رود.
        document.querySelectorAll("[data-account-link],[data-admin-link]")
          .forEach(el => el.hidden = true);
        if (authLink) { authLink.textContent = "مدیر"; authLink.href = "admin.html"; }
        document.querySelectorAll('.mobile-bottom-nav a[href="account.html"]')
          .forEach(el => { el.href = "admin.html"; el.innerHTML = "<span>🛠</span>مدیریت"; });
      } else {
        // پنل کاربری فقط برای کاربر واردشده دیده می‌شود.
        document.querySelectorAll("[data-account-link]").forEach(el => el.hidden = false);
      }
    }
  }
});
