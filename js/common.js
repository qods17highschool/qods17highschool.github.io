document.addEventListener("DOMContentLoaded", async () => {
  // منوی پایین موبایل، مثل اپ‌های فروشگاهی
  const page = location.pathname.split("/").pop() || "index.html";
  const nav = document.createElement("nav");
  nav.className = "mobile-bottom-nav";
  nav.innerHTML = [
    ["index.html", "⌂", "خانه"],
    ["index.html#products", "▦", "محصولات"],
    ["cart.html", "🛒", "سبد خرید"],
    ["account.html", "👤", "حساب من"]
  ].map(([href, icon, label]) =>
    `<a href="${href}" class="${page === href.split("#")[0] && !href.includes("#") ? "active" : ""}"><span>${icon}</span>${label}</a>`).join("");
  document.body.appendChild(nav);
  const menu = document.querySelector("[data-menu-toggle]");
  menu?.addEventListener("click", () => document.querySelector(".nav-links")?.classList.toggle("open"));
  const count = document.querySelectorAll("[data-cart-count]");
  try {
    const cart = JSON.parse(localStorage.getItem("ghods_cart") || "[]");
    count.forEach(el => el.textContent = cart.reduce((n,x)=>n + Number(x.quantity||0),0));
  } catch {}
  const authLink = document.querySelector("[data-auth-link]");
  if (window.db) {
    const { data } = await window.db.auth.getSession();
    if (data.session) {
      if (authLink) {
        authLink.textContent = "حساب کاربری";
        authLink.href = "account.html";
      }
      // پنل کاربری فقط برای کاربر واردشده دیده می‌شود.
      document.querySelectorAll("[data-account-link]").forEach(el => el.hidden = false);
      // لینک مدیریت فقط برای مدیر دیده می‌شود.
      const { data: profile } = await window.db.from("profiles")
        .select("role").eq("id", data.session.user.id).maybeSingle();
      if (profile?.role === "admin") {
        document.querySelectorAll("[data-admin-link]").forEach(el => el.hidden = false);
      }
    }
  }
});
