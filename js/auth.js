const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
const switchers = document.querySelectorAll("[data-auth-mode]");
switchers.forEach(btn => btn.addEventListener("click", () => {
  document.getElementById("login-panel").hidden = btn.dataset.authMode !== "login";
  document.getElementById("signup-panel").hidden = btn.dataset.authMode !== "signup";
}));

// ثبت‌نام و ورود با شماره موبایل و گذرواژه انجام می‌شود؛ کد پیامکی و ایمیل تأیید لازم نیست.
// در پشت صحنه شماره به یک شناسه داخلی تبدیل می‌شود تا Supabase Auth بدون پیامک کار کند.
function normalizePhone(value) {
  let phone = String(value || "")
    .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
    .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/[\s\-()]/g, "");
  if (phone.startsWith("+98")) phone = "0" + phone.slice(3);
  else if (phone.startsWith("98") && phone.length === 12) phone = "0" + phone.slice(2);
  return phone;
}
function phoneToAccountId(phone) {
  return `${phone}@qods17highschool.example.com`;
}
function friendlyAuthError(err) {
  const message = String(err?.message || "");
  if (/already registered|already exists/i.test(message)) return "با این شماره موبایل قبلاً حساب ساخته شده است؛ وارد شوید.";
  if (/invalid login credentials/i.test(message)) return "شماره موبایل یا گذرواژه درست نیست.";
  if (/password/i.test(message)) return "گذرواژه باید حداقل ۶ نویسه باشد.";
  return message;
}
loginForm?.addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const fd = new FormData(loginForm);
    const identifier = String(fd.get("identifier") || "").trim();
    // مدیر سایت با ایمیل وارد می‌شود؛ بقیه کاربرها با شماره موبایل.
    const email = identifier.includes("@") ? identifier : phoneToAccountId(normalizePhone(identifier));
    const { error } = await requireDb().auth.signInWithPassword({
      email, password: fd.get("password")
    });
    if (error) throw error;
    location.href = "account.html";
  } catch (err) { toast(friendlyAuthError(err),"error"); }
});
signupForm?.addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const fd = new FormData(signupForm);
    const phone = normalizePhone(fd.get("phone"));
    if (!/^09\d{9}$/.test(phone)) throw new Error("شماره موبایل را درست وارد کنید؛ مثل ۰۹۱۲۳۴۵۶۷۸۹");
    if (fd.get("password") !== fd.get("confirm")) throw new Error("تکرار گذرواژه مطابقت ندارد.");
    const { data, error } = await requireDb().auth.signUp({
      email: phoneToAccountId(phone), password: fd.get("password"),
      options: { data: { full_name: fd.get("full_name"), phone } }
    });
    if (error) throw error;
    if (data.session) location.href = "account.html";
    else toast("حساب ساخته شد؛ حالا با شماره موبایل و گذرواژه وارد شوید.","success");
  } catch (err) { toast(friendlyAuthError(err),"error"); }
});
