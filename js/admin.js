// پنل مدیریت داخل سایت؛ فقط کاربری که نقشش در دیتابیس admin است به آن دسترسی دارد.
// قانون‌های امنیتی دیتابیس (RLS) هم جداگانه جلوی دسترسی بقیه را می‌گیرند.
const adminRoot = document.getElementById("admin-content");
let currentAdminId = null;
let allUsers = [];

const roleLabels = { buyer: "خریدار", seller: "فروشنده", admin: "مدیر" };
const productStatusLabels = { pending: "در انتظار تأیید", approved: "منتشرشده", rejected: "ردشده", archived: "بایگانی‌شده" };
const requestStatusLabels = { pending: "در انتظار بررسی", approved: "تأییدشده", rejected: "ردشده" };
const faDate = value => new Date(value).toLocaleDateString("fa-IR");

async function initAdmin() {
  try {
    const user = await getSessionUser(), profile = await getProfile(user.id);
    if (profile.role !== "admin") throw new Error("دسترسی به این صفحه فقط برای مدیر مجاز است.");
    currentAdminId = user.id;
    await loadAdmin();
  } catch (e) {
    adminRoot.innerHTML = `<div class="empty-state">${escapeHtml(e.message)} <a href="auth.html">ورود</a></div>`;
  }
}

async function loadAdmin() {
  await Promise.all([loadStats(), loadSellerRequests(), loadUsers(), loadAllProducts(), loadOrders()]);
}

async function countRows(table, filters = {}) {
  let query = requireDb().from(table).select("id", { count: "exact", head: true });
  for (const [column, value] of Object.entries(filters)) query = query.eq(column, value);
  const { count, error } = await query;
  if (error) throw error;
  return count || 0;
}

async function loadStats() {
  const [users, sellers, pendingRequests, products, pendingProducts, orders] = await Promise.all([
    countRows("profiles"),
    countRows("profiles", { role: "seller" }),
    countRows("seller_requests", { status: "pending" }),
    countRows("products"),
    countRows("products", { status: "pending" }),
    countRows("orders")
  ]);
  const stats = [
    [users, "کاربر"], [sellers, "فروشنده"],
    [pendingRequests, "درخواست فروشندگی در انتظار"], [products, "محصول"],
    [pendingProducts, "محصول در انتظار تأیید"], [orders, "سفارش"]
  ];
  document.getElementById("admin-stats").innerHTML = stats.map(([value, label]) =>
    `<div class="admin-stat"><b>${Number(value).toLocaleString("fa-IR")}</b><span>${label}</span></div>`).join("");
}

async function loadSellerRequests() {
  const { data, error } = await requireDb().from("seller_requests")
    .select("*,profiles(full_name,phone)").order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  document.getElementById("seller-requests").innerHTML = data.map(r => `
    <div class="manage-row"><div>
      <b>${escapeHtml(r.shop_name)}</b>
      <small>${escapeHtml(r.profiles?.full_name || "کاربر")} · ${escapeHtml(r.phone || r.profiles?.phone || "بدون شماره")} · ${faDate(r.created_at)} · وضعیت: ${requestStatusLabels[r.status] || r.status}</small>
      <small>${escapeHtml(r.description || "")}</small>
    </div>
    ${r.status === "pending" ? `<button class="btn btn-primary btn-small" data-approve-seller="${r.id}">تأیید فروشنده</button>
    <button class="btn btn-danger btn-small" data-reject-seller="${r.id}">رد</button>` : ""}
    </div>`).join("") || "<p class='muted'>هنوز درخواست فروشندگی ثبت نشده است.</p>";
  document.querySelectorAll("[data-approve-seller]").forEach(b => b.onclick = () => reviewSeller(b.dataset.approveSeller, true));
  document.querySelectorAll("[data-reject-seller]").forEach(b => b.onclick = () => reviewSeller(b.dataset.rejectSeller, false));
}

async function reviewSeller(id, approve) {
  if (!confirm(approve ? "این کاربر فروشنده شود و پنل فروشنده برایش باز شود؟" : "درخواست فروشندگی این کاربر رد شود؟")) return;
  const { error } = await requireDb().rpc("review_seller_request", { request_id: id, approve });
  if (error) { toast(error.message, "error"); return; }
  toast(approve ? "فروشنده تأیید شد و پنل فروشنده برایش باز شد." : "درخواست فروشندگی رد شد.", "success");
  loadStats(); loadSellerRequests(); loadUsers();
}

async function loadUsers() {
  const { data, error } = await requireDb().from("profiles")
    .select("id,full_name,phone,role,created_at").order("created_at", { ascending: false }).limit(200);
  if (error) throw error;
  allUsers = data;
  renderUsers("");
}

function renderUsers(term) {
  const query = term.trim();
  const rows = allUsers.filter(u => !query || (u.full_name || "").includes(query) || (u.phone || "").includes(query));
  document.getElementById("all-users").innerHTML = rows.map(u => `
    <div class="manage-row"><div>
      <b>${escapeHtml(u.full_name || "بدون نام")}${u.id === currentAdminId ? " (خودت)" : ""}</b>
      <small>${escapeHtml(u.phone || "بدون شماره")} · نقش: ${roleLabels[u.role] || u.role} · عضویت: ${faDate(u.created_at)}</small>
    </div>
    ${u.id === currentAdminId ? "" : `<select data-user-role="${u.id}" aria-label="نقش کاربر">
      ${Object.entries(roleLabels).map(([value, label]) =>
        `<option value="${value}" ${u.role === value ? "selected" : ""}>${label}</option>`).join("")}
    </select>`}
    </div>`).join("") || "<p class='muted'>کاربری پیدا نشد.</p>";
  document.querySelectorAll("[data-user-role]").forEach(select => select.onchange = async () => {
    if (!confirm(`نقش این کاربر «${roleLabels[select.value]}» شود؟`)) { loadUsers(); return; }
    const { error } = await requireDb().rpc("admin_set_user_role",
      { target_user: select.dataset.userRole, new_role: select.value });
    if (error) { toast(error.message, "error"); loadUsers(); return; }
    toast("نقش کاربر تغییر کرد.", "success");
    loadStats(); loadUsers();
  });
}

document.getElementById("user-search")?.addEventListener("input", e => renderUsers(e.target.value));

async function loadAllProducts() {
  const { data, error } = await requireDb().from("products")
    .select("*,profiles(full_name,phone)").order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  document.getElementById("all-products").innerHTML = data.map(p => `
    <div class="manage-row"><div>
      <b>${escapeHtml(p.title)}</b>
      <small>فروشنده: ${escapeHtml(p.profiles?.full_name || "")} ${escapeHtml(p.profiles?.phone || "")} · ${money(p.price)} · ${productStatusLabels[p.status] || p.status} · ${faDate(p.created_at)}</small>
      <details><summary>جزئیات محصول</summary>
        دسته: ${escapeHtml(p.category)} · نوع: ${p.product_type === "digital" ? "دیجیتال" : "فیزیکی"} · موجودی: ${p.stock_unlimited?"بی‌نهایت ∞":Number(p.stock).toLocaleString("fa-IR")}<br>
        ${escapeHtml(p.description || "بدون توضیح")}
        ${p.image_url ? `<br><a href="${escapeHtml(p.image_url)}" target="_blank" rel="noopener">دیدن عکس محصول</a>` : ""}
      </details>
    </div>
    <select data-product-status="${p.id}" aria-label="وضعیت محصول">
      ${Object.entries(productStatusLabels).map(([value, label]) =>
        `<option value="${value}" ${p.status === value ? "selected" : ""}>${label}</option>`).join("")}
    </select>
    <button class="btn btn-danger btn-small" data-delete-product="${p.id}">حذف</button>
    </div>`).join("") || "<p class='muted'>محصولی ثبت نشده است.</p>";
  document.querySelectorAll("[data-product-status]").forEach(select => select.onchange = async () => {
    const { error } = await requireDb().from("products").update({ status: select.value }).eq("id", select.dataset.productStatus);
    if (error) { toast(error.message, "error"); loadAllProducts(); return; }
    toast("وضعیت محصول تغییر کرد.", "success");
    loadStats(); loadAllProducts();
  });
  document.querySelectorAll("[data-delete-product]").forEach(button => button.onclick = async () => {
    if (!confirm("این محصول برای همیشه حذف شود؟")) return;
    const { error } = await requireDb().from("products").delete().eq("id", button.dataset.deleteProduct);
    if (error) { toast(error.message, "error"); return; }
    toast("محصول حذف شد.", "success");
    loadStats(); loadAllProducts();
  });
}

async function loadOrders() {
  const { data, error } = await requireDb().from("orders")
    .select("id,total_amount,status,created_at,profiles(full_name,phone),order_items(product_title,unit_price,quantity)")
    .order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  const statusLabels = { pending: "در انتظار", paid: "پرداخت‌شده", processing: "در حال آماده‌سازی", shipped: "ارسال‌شده", completed: "تکمیل‌شده", cancelled: "لغوشده" };
  document.getElementById("all-orders").innerHTML = data.map(o => `
    <div class="manage-row"><div>
      <b>${escapeHtml(o.profiles?.full_name || "خریدار")} · ${money(o.total_amount)}</b>
      <small>${escapeHtml(o.profiles?.phone || "")} · کد سفارش ${o.id.slice(0, 8)} · ${faDate(o.created_at)}</small>
      <details><summary>اقلام سفارش</summary>
        ${(o.order_items || []).map(item =>
          `${escapeHtml(item.product_title)} × ${Number(item.quantity).toLocaleString("fa-IR")} — ${money(item.unit_price)}`).join("<br>") || "بدون قلم"}
      </details>
    </div>
    <select data-order-status="${o.id}" aria-label="وضعیت سفارش">
      ${Object.entries(statusLabels).map(([value, label]) =>
        `<option value="${value}" ${o.status === value ? "selected" : ""}>${label}</option>`).join("")}
    </select></div>`).join("") || "<p class='muted'>سفارشی وجود ندارد.</p>";
  document.querySelectorAll("[data-order-status]").forEach(select => select.onchange = async () => {
    const { error } = await requireDb().from("orders").update({ status: select.value }).eq("id", select.dataset.orderStatus);
    if (error) toast(error.message, "error");
    else toast("وضعیت سفارش به‌روزرسانی شد.", "success");
  });
}

document.getElementById("admin-logout")?.addEventListener("click", async () => {
  await requireDb().auth.signOut();
  location.href = "index.html";
});
initAdmin();
