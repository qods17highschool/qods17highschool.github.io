const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
const switchers = document.querySelectorAll("[data-auth-mode]");
switchers.forEach(btn => btn.addEventListener("click", () => {
  document.getElementById("login-panel").hidden = btn.dataset.authMode !== "login";
  document.getElementById("signup-panel").hidden = btn.dataset.authMode !== "signup";
}));
loginForm?.addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const fd = new FormData(loginForm);
    const { error } = await requireDb().auth.signInWithPassword({
      email: fd.get("email"), password: fd.get("password")
    });
    if (error) throw error;
    location.href = "account.html";
  } catch (err) { toast(err.message,"error"); }
});
signupForm?.addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const fd = new FormData(signupForm);
    if (fd.get("password") !== fd.get("confirm")) throw new Error("تکرار گذرواژه مطابقت ندارد.");
    const { data, error } = await requireDb().auth.signUp({
      email: fd.get("email"), password: fd.get("password"),
      options: { data: { full_name: fd.get("full_name"), phone: fd.get("phone") || "" } }
    });
    if (error) throw error;
    if (data.session) location.href = "account.html";
    else toast("ثبت‌نام انجام شد. ایمیل خود را برای تأیید حساب بررسی کنید.","success");
  } catch (err) { toast(err.message,"error"); }
});
