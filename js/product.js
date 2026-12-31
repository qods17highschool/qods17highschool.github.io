const params = new URLSearchParams(location.search);
const productId = params.get("id");
const root = document.getElementById("product-detail");
async function loadProduct() {
  try {
    if (!productId) throw new Error("شناسه محصول مشخص نیست.");
    const { data:p, error } = await requireDb().from("products")
      .select("*").eq("id",productId).eq("status","approved").single();
    if (error) throw error;
    root.innerHTML = `
      <div class="detail-image">${p.image_url ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.title)}">` : "قدس"}</div>
      <div class="detail-content">
        <span class="eyebrow">${escapeHtml(p.category)} · ${p.product_type==="digital"?"محصول دیجیتال":"محصول فیزیکی"}</span>
        <h1 data-edit-product="title">${escapeHtml(p.title)}</h1>
        <p data-edit-product="description">${escapeHtml(p.description || "توضیحی ثبت نشده است.")}</p>
        <div class="detail-seller">🏪 فروشنده: <b>${escapeHtml(p.seller_name || "هنرجوی هنرستان")}</b></div>
        <div class="detail-price">${money(p.price)}</div>
        <div class="form-row"><label for="quantity">تعداد</label><input id="quantity" type="number" min="1" max="${p.stock_unlimited ? 99 : p.stock}" value="1"></div>
        <div class="muted" style="font-size:13px">${p.stock_unlimited?"موجودی: بی‌نهایت ∞":"موجودی: "+Number(p.stock).toLocaleString("fa-IR")}</div><button class="btn btn-primary" id="add-cart">افزودن به سبد خرید</button><span id="course-access"></span>
      </div>`;
    if(p.product_type==="digital"){
      const {data:content}=await requireDb().from("product_digital_contents").select("product_id").eq("product_id",p.id).maybeSingle();
      if(content)document.getElementById("course-access").innerHTML=` <a class="btn btn-light" href="course.html?id=${p.id}">مشاهده دوره</a>`;
    }
    document.getElementById("add-cart").addEventListener("click",()=>{
      const qty = Number(document.getElementById("quantity").value);
      if (!Number.isInteger(qty) || qty < 1 || (!p.stock_unlimited && qty > p.stock)) {
        toast("تعداد انتخاب‌شده معتبر نیست.","error"); return;
      }
      const cart = JSON.parse(localStorage.getItem("ghods_cart") || "[]");
      const existing = cart.find(x=>x.id===p.id);
      if (existing) existing.quantity += qty;
      else cart.push({id:p.id,title:p.title,price:p.price,quantity:qty,seller_id:p.seller_id,product_type:p.product_type});
      localStorage.setItem("ghods_cart",JSON.stringify(cart));
      window.updateCartBadge?.(true); toast("محصول به سبد خرید اضافه شد.","success");
    });
  } catch(e) { root.innerHTML = `<div class="empty-state">${escapeHtml(e.message)}</div>`; }
}
loadProduct();

// نظرات کاربران؛ نظر جدید بعد از تأیید مدیر نمایش داده می‌شود.
async function loadComments() {
  const box = document.getElementById("comments-box");
  if (!box || !productId) return;
  const { data: comments } = await requireDb().from("comments")
    .select("author_name,rating,body,created_at")
    .eq("product_id", productId).eq("status", "approved")
    .order("created_at", { ascending: false });
  const list = comments || [];
  const avg = list.length ? (list.reduce((s, c) => s + c.rating, 0) / list.length) : 0;
  const stars = n => "★".repeat(n) + "☆".repeat(5 - n);
  box.innerHTML = `
    <h2>نظرات خریداران ${list.length ? `<small class="muted">(${list.length.toLocaleString("fa-IR")} نظر · میانگین ${avg.toLocaleString("fa-IR", { maximumFractionDigits: 1 })} از ۵)</small>` : ""}</h2>
    ${list.length ? list.map(c => `<article class="comment-card">
      <div class="comment-head"><span class="comment-avatar">${escapeHtml((c.author_name || "؟").trim()[0])}</span>
      <b>${escapeHtml(c.author_name)}</b><span class="comment-stars">${stars(c.rating)}</span>
      <small class="muted">${new Date(c.created_at).toLocaleDateString("fa-IR")}</small></div>
      <p>${escapeHtml(c.body)}</p></article>`).join("")
      : "<p class='muted'>هنوز نظری برای این محصول ثبت نشده؛ اولین نفر باش!</p>"}
    <form id="comment-form" class="comment-form">
      <b>نظر تو چیه؟</b>
      <div class="star-picker" id="star-picker">${[1,2,3,4,5].map(n =>
        `<button type="button" data-star="${n}" aria-label="${n} ستاره">★</button>`).join("")}</div>
      <textarea class="field" id="comment-body" rows="3" required minlength="2" maxlength="1000"
        placeholder="تجربه‌ات از این محصول رو بنویس…"></textarea>
      <button class="btn btn-primary">ثبت نظر</button>
      <small class="muted">نظرت بعد از تأیید مدیر نمایش داده می‌شود.</small>
    </form>`;
  let rating = 5;
  const paint = () => box.querySelectorAll("[data-star]").forEach(b =>
    b.classList.toggle("on", Number(b.dataset.star) <= rating));
  paint();
  box.querySelectorAll("[data-star]").forEach(b => b.addEventListener("click", () => {
    rating = Number(b.dataset.star); paint();
  }));
  document.getElementById("comment-form").addEventListener("submit", async e => {
    e.preventDefault();
    const user = await getSessionUser();
    if (!user) { toast("برای ثبت نظر اول وارد حسابت شو.", "error"); location.href = "auth.html"; return; }
    const { data: profile } = await requireDb().from("profiles")
      .select("full_name").eq("id", user.id).maybeSingle();
    const { error } = await requireDb().from("comments").insert({
      product_id: productId, user_id: user.id,
      author_name: profile?.full_name || "هنرجوی هنرستان",
      rating, body: document.getElementById("comment-body").value.trim(), status: "pending"
    });
    if (error) { toast(error.message, "error"); return; }
    e.target.reset(); rating = 5; paint();
    toast("نظرت ثبت شد و بعد از تأیید مدیر نمایش داده می‌شود.", "success");
  });
}
loadComments();
