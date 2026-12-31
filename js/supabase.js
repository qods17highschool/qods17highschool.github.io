const supabaseReady = () =>
  window.supabase && window.SUPABASE_URL?.startsWith("https://") &&
  !window.SUPABASE_URL.includes("YOUR-PROJECT") &&
  window.SUPABASE_ANON_KEY && !window.SUPABASE_ANON_KEY.includes("YOUR_");

window.db = supabaseReady()
  ? window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY)
  : null;

window.requireDb = () => {
  if (!window.db) throw new Error("ابتدا آدرس و کلید Supabase را در فایل js/config.js وارد کنید.");
  return window.db;
};

window.toast = (message, type="info") => {
  const el = document.getElementById("toast");
  if (!el) { alert(message); return; }
  el.textContent = message;
  el.className = `toast show ${type}`;
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.className = "toast", 3500);
};

window.money = value => new Intl.NumberFormat("fa-IR").format(Number(value || 0)) + " تومان";
window.escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[c]));
window.getSessionUser = async () => {
  const { data, error } = await requireDb().auth.getUser();
  if (error) throw error;
  return data.user;
};
window.getProfile = async (id) => {
  const { data, error } = await requireDb().from("profiles").select("*").eq("id", id).single();
  if (error) throw error;
  return data;
};
window.uploadProductImage = async (file, userId) => {
  if (!file || !file.size) return null;
  if (!file.type.startsWith("image/")) throw new Error("فقط فایل تصویری مجاز است.");
  if (file.size > 5 * 1024 * 1024) throw new Error("حجم تصویر باید کمتر از ۵ مگابایت باشد.");
  const ext = (file.name.split(".").pop() || "jpg").replace(/[^a-z0-9]/gi,"");
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await requireDb().storage.from("product-images").upload(path, file, { upsert:false });
  if (error) throw error;
  const { data } = requireDb().storage.from("product-images").getPublicUrl(path);
  return data.publicUrl;
};
