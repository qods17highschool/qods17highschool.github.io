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
        <h1>${escapeHtml(p.title)}</h1>
        <p>${escapeHtml(p.description || "توضیحی ثبت نشده است.")}</p>
        <div class="detail-seller">ارائه‌دهنده: فروشنده بازارچه</div>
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
      toast("محصول به سبد خرید اضافه شد.","success");
    });
  } catch(e) { root.innerHTML = `<div class="empty-state">${escapeHtml(e.message)}</div>`; }
}
loadProduct();
