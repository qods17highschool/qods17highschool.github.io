document.addEventListener("DOMContentLoaded", async () => {
  const menu = document.querySelector("[data-menu-toggle]");
  menu?.addEventListener("click", () => document.querySelector(".nav-links")?.classList.toggle("open"));
  const count = document.querySelectorAll("[data-cart-count]");
  try {
    const cart = JSON.parse(localStorage.getItem("ghods_cart") || "[]");
    count.forEach(el => el.textContent = cart.reduce((n,x)=>n + Number(x.quantity||0),0));
  } catch {}
  const authLink = document.querySelector("[data-auth-link]");
  if (authLink && window.db) {
    const { data } = await window.db.auth.getSession();
    if (data.session) {
      authLink.textContent = "حساب کاربری";
      authLink.href = "account.html";
    }
  }
});
