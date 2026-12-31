const adminRoot=document.getElementById("admin-content");
async function initAdmin(){
 try{
  const user=await getSessionUser(),p=await getProfile(user.id);
  if(p.role!=="admin") throw new Error("دسترسی به این صفحه فقط برای مدیر مجاز است.");
  await Promise.all([loadSellerRequests(),loadPending(),loadAllProducts(),loadOrders()]);
 }catch(e){adminRoot.innerHTML=`<div class="empty-state">${escapeHtml(e.message)} <a href="auth.html">ورود</a></div>`;}
}

async function loadSellerRequests(){
 const {data,error}=await requireDb().from("seller_requests")
  .select("*,profiles(full_name,phone)").eq("status","pending").order("created_at");
 if(error)throw error;
 document.getElementById("seller-requests").innerHTML=data.map(r=>`<div class="manage-row"><div><b>${escapeHtml(r.shop_name)}</b><small>${escapeHtml(r.profiles?.full_name||"کاربر")} · ${escapeHtml(r.phone||r.profiles?.phone||"بدون شماره")} · ${new Date(r.created_at).toLocaleDateString("fa-IR")}</small><small>${escapeHtml(r.description||"")}</small></div><button class="btn btn-primary btn-small" data-approve-seller="${r.id}">تأیید فروشنده</button><button class="btn btn-danger btn-small" data-reject-seller="${r.id}">رد</button></div>`).join("")||"<p class='muted'>درخواست فروشندگی در انتظار بررسی وجود ندارد.</p>";
 document.querySelectorAll("[data-approve-seller]").forEach(b=>b.onclick=()=>reviewSeller(b.dataset.approveSeller,true));
 document.querySelectorAll("[data-reject-seller]").forEach(b=>b.onclick=()=>reviewSeller(b.dataset.rejectSeller,false));
}
async function reviewSeller(id,approve){
 if(!confirm(approve?"این کاربر فروشنده شود و پنل فروشنده برایش باز شود؟":"درخواست فروشندگی این کاربر رد شود؟"))return;
 const {error}=await requireDb().rpc("review_seller_request",{request_id:id,approve});
 if(error){toast(error.message,"error");return;}
 toast(approve?"فروشنده تأیید شد و پنل فروشنده برایش باز شد.":"درخواست فروشندگی رد شد.","success");
 loadSellerRequests();
}
async function loadPending(){
 const {data,error}=await requireDb().from("products").select("*,profiles(full_name)").eq("status","pending").order("created_at");
 if(error)throw error;
 document.getElementById("pending-products").innerHTML=data.map(p=>`<div class="manage-row"><div><b>${escapeHtml(p.title)}</b><small>${escapeHtml(p.profiles?.full_name||"")} · ${money(p.price)}</small></div><button class="btn btn-primary btn-small" data-approve="${p.id}">تأیید</button><button class="btn btn-danger btn-small" data-reject="${p.id}">رد</button></div>`).join("")||"<p class='muted'>محصول در انتظار بررسی وجود ندارد.</p>";
 document.querySelectorAll("[data-approve]").forEach(b=>b.onclick=()=>moderate(b.dataset.approve,"approved"));
 document.querySelectorAll("[data-reject]").forEach(b=>b.onclick=()=>moderate(b.dataset.reject,"rejected"));
}
async function moderate(id,status){
 const {error}=await requireDb().from("products").update({status}).eq("id",id);
 if(error){toast(error.message,"error");return;}toast("وضعیت محصول تغییر کرد.","success");loadPending();loadAllProducts();
}
async function loadAllProducts(){
 const {data,error}=await requireDb().from("products").select("id,title,status,price,profiles(full_name)").order("created_at",{ascending:false}).limit(100);
 if(error)throw error;
 document.getElementById("all-products").innerHTML=data.map(p=>`<div class="manage-row"><div><b>${escapeHtml(p.title)}</b><small>${escapeHtml(p.profiles?.full_name||"")} · ${money(p.price)} · ${escapeHtml(p.status)}</small></div></div>`).join("")||"<p class='muted'>محصولی ثبت نشده است.</p>";
}
async function loadOrders(){
 const {data,error}=await requireDb().from("orders").select("id,total_amount,status,created_at,profiles(full_name)").order("created_at",{ascending:false}).limit(100);
 if(error)throw error;
 document.getElementById("all-orders").innerHTML=data.map(o=>`<div class="manage-row"><div><b>${escapeHtml(o.profiles?.full_name||"خریدار")} · ${money(o.total_amount)}</b><small>${o.id.slice(0,8)} · ${new Date(o.created_at).toLocaleDateString("fa-IR")}</small></div><select data-order-status="${o.id}"><option value="pending" ${o.status==="pending"?"selected":""}>در انتظار</option><option value="paid" ${o.status==="paid"?"selected":""}>پرداخت‌شده</option><option value="processing" ${o.status==="processing"?"selected":""}>در حال آماده‌سازی</option><option value="shipped" ${o.status==="shipped"?"selected":""}>ارسال‌شده</option><option value="completed" ${o.status==="completed"?"selected":""}>تکمیل‌شده</option><option value="cancelled" ${o.status==="cancelled"?"selected":""}>لغوشده</option></select></div>`).join("")||"<p class='muted'>سفارشی وجود ندارد.</p>";
 document.querySelectorAll("[data-order-status]").forEach(s=>s.onchange=async()=>{const {error}=await requireDb().from("orders").update({status:s.value}).eq("id",s.dataset.orderStatus);if(error)toast(error.message,"error");else toast("وضعیت سفارش به‌روزرسانی شد.","success");});
}
document.getElementById("admin-logout")?.addEventListener("click",async()=>{await requireDb().auth.signOut();location.href="index.html";});
initAdmin();
