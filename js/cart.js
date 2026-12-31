const cartRoot = document.getElementById("cart-content");
function readCart(){ return JSON.parse(localStorage.getItem("ghods_cart") || "[]"); }
function drawCart(){
  const cart=readCart();
  if(!cart.length){cartRoot.innerHTML='<div class="empty-state">سبد خرید شما خالی است. <a href="index.html">مشاهده محصولات</a></div>';return;}
  cartRoot.innerHTML=`<div class="table-wrap"><table><thead><tr><th>محصول</th><th>قیمت واحد</th><th>تعداد</th><th>جمع</th><th></th></tr></thead><tbody>
  ${cart.map((x,i)=>`<tr><td>${escapeHtml(x.title)}</td><td>${money(x.price)}</td><td><input class="qty-input" type="number" min="1" value="${x.quantity}" data-qty="${i}"></td><td>${money(x.price*x.quantity)}</td><td><button class="icon-btn" data-remove="${i}">حذف</button></td></tr>`).join("")}
  </tbody></table></div><div class="cart-summary"><strong>مجموع: ${money(cart.reduce((s,x)=>s+x.price*x.quantity,0))}</strong><button class="btn btn-primary" id="checkout">ثبت سفارش</button></div>`;
  cartRoot.querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>{const c=readCart();c.splice(Number(b.dataset.remove),1);localStorage.setItem("ghods_cart",JSON.stringify(c));drawCart();});
  cartRoot.querySelectorAll("[data-qty]").forEach(b=>b.onchange=()=>{const c=readCart();c[Number(b.dataset.qty)].quantity=Math.max(1,Math.floor(Number(b.value)||1));localStorage.setItem("ghods_cart",JSON.stringify(c));drawCart();});
  document.getElementById("checkout").onclick=checkout;
}
async function checkout(){
  try{
    const user=await getSessionUser();
    const cart=readCart();
    if(!cart.length) return;
    const ids=[...new Set(cart.map(x=>x.id))];
    const {data:products,error}=await requireDb().from("products").select("id,title,price,seller_id,product_type,stock,stock_unlimited,status").in("id",ids);
    if(error) throw error;
    if(products.length!==ids.length) throw new Error("برخی محصولات دیگر در دسترس نیستند.");
    const byId=Object.fromEntries(products.map(p=>[p.id,p]));
    for(const item of cart){
      const p=byId[item.id];
      if(!p || p.status!=="approved" || Number(p.price)!==Number(item.price)) throw new Error("قیمت یا وضعیت یکی از محصولات تغییر کرده است؛ صفحه را تازه‌سازی کنید.");
      if(!p.stock_unlimited && item.quantity>p.stock) throw new Error(`موجودی ${p.title} کافی نیست.`);
    }
    const total=cart.reduce((s,x)=>s+x.price*x.quantity,0);
    const {data:order,error:orderError}=await requireDb().from("orders").insert({
      buyer_id:user.id,total_amount:total,status:"pending"
    }).select().single();
    if(orderError) throw orderError;
    const items=cart.map(x=>({order_id:order.id,product_id:x.id,seller_id:byId[x.id].seller_id,
      product_title:byId[x.id].title,unit_price:byId[x.id].price,quantity:x.quantity}));
    const {error:itemError}=await requireDb().from("order_items").insert(items);
    if(itemError) { await requireDb().from("orders").delete().eq("id",order.id); throw itemError; }
    localStorage.removeItem("ghods_cart");
    toast("سفارش با موفقیت ثبت شد. پرداخت آنلاین هنوز فعال نیست.","success");
    setTimeout(()=>location.href="account.html",900);
  }catch(e){toast(e.message,"error");}
}
drawCart();
