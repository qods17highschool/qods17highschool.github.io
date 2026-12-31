const accountRoot=document.getElementById("account-content");
let currentUser, profile, sellerRequest=null;
async function initAccount(){
 try{
  currentUser=await getSessionUser(); profile=await getProfile(currentUser.id);
  document.getElementById("welcome-name").textContent=profile.full_name||currentUser.email;
  document.getElementById("role-label").textContent=({buyer:"خریدار",seller:"فروشنده",admin:"مدیر"})[profile.role]||"کاربر";
  if(profile.role==="admin"){location.href="admin.html";return;}
  document.getElementById("seller-tools").hidden=profile.role!=="seller";
  await Promise.all([loadMyOrders(),profile.role==="seller"?loadMyProducts():loadSellerRequest()]);
 }catch(e){accountRoot.innerHTML=`<div class="empty-state">${escapeHtml(e.message)} <a href="auth.html">ورود</a></div>`;}
}

async function loadSellerRequest(){
 const section=document.getElementById("seller-request"),form=document.getElementById("seller-request-form"),box=document.getElementById("seller-request-status");
 section.hidden=false;
 const {data,error}=await requireDb().from("seller_requests").select("*").eq("user_id",currentUser.id).maybeSingle();
 if(error)throw error;
 sellerRequest=data;
 if(!data){box.innerHTML="<p class='muted'>الان خریدار هستی. اگر می‌خواهی محصولاتت را در بازارچه بفروشی، این فرم را پر کن تا درخواستت برای مدیر سایت ارسال شود.</p>";form.hidden=false;return;}
 if(data.status==="pending"){box.innerHTML=`<p>درخواست فروشندگی فروشگاه «${escapeHtml(data.shop_name)}» ارسال شده و <b>در انتظار تأیید مدیر</b> است.</p>`;form.hidden=true;return;}
 if(data.status==="rejected"){box.innerHTML="<p>درخواست قبلی‌ات رد شده است. می‌توانی اطلاعات را اصلاح کنی و دوباره بفرستی.</p>";form.hidden=false;
  form.elements.shop_name.value=data.shop_name;form.elements.description.value=data.description||"";form.elements.phone.value=data.phone||"";return;}
 box.innerHTML="<p>درخواستت تأیید شده است. یک بار خارج و دوباره وارد شو تا پنل فروشنده باز شود.</p>";form.hidden=true;
}
document.getElementById("seller-request-form")?.addEventListener("submit",async e=>{
 e.preventDefault();
 try{
  const fd=new FormData(e.currentTarget);
  const payload={user_id:currentUser.id,shop_name:fd.get("shop_name"),description:fd.get("description")||"",phone:fd.get("phone")||null,status:"pending"};
  const result=sellerRequest
    ? await requireDb().from("seller_requests").update(payload).eq("id",sellerRequest.id)
    : await requireDb().from("seller_requests").insert(payload);
  if(result.error)throw result.error;
  toast("درخواست فروشندگی برای مدیر ارسال شد.","success");loadSellerRequest();
 }catch(err){toast(err.message,"error");}
});
async function loadMyOrders(){
 const {data,error}=await requireDb().from("orders").select("id,total_amount,status,created_at,order_items(product_title,quantity,unit_price)").eq("buyer_id",currentUser.id).order("created_at",{ascending:false});
 if(error) throw error;
 document.getElementById("my-orders").innerHTML=data.length?data.map(o=>`<div class="order-card"><div><strong>سفارش ${o.id.slice(0,8)}</strong><small>${new Date(o.created_at).toLocaleDateString("fa-IR")}</small></div><p>${o.order_items.map(i=>`${escapeHtml(i.product_title)} × ${i.quantity}`).join("، ")}</p><b>${money(o.total_amount)}</b><span class="status">${escapeHtml(o.status)}</span></div>`).join(""):"<p class='muted'>هنوز سفارشی ثبت نکرده‌اید.</p>";
}
async function loadMyProducts(){
 const {data,error}=await requireDb().from("products").select("*").eq("seller_id",currentUser.id).order("created_at",{ascending:false});
 if(error) throw error;
 document.getElementById("my-products").innerHTML=data.map(p=>`<div class="manage-row"><div><b>${escapeHtml(p.title)}</b><small>${money(p.price)} · وضعیت: ${escapeHtml(p.status)}</small></div><button class="btn btn-light btn-small" data-edit="${p.id}">ویرایش</button><button class="btn btn-danger btn-small" data-delete="${p.id}">حذف</button></div>`).join("")||"<p class='muted'>محصولی ثبت نکرده‌اید.</p>";
 document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editProduct(b.dataset.edit,data.find(p=>p.id===b.dataset.edit)));
 document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>deleteProduct(b.dataset.delete));
}
function resetProductForm(){document.getElementById("product-form").reset();document.getElementById("editing-id").value="";}
async function editProduct(id,p){
 const f=document.getElementById("product-form"); f.elements.title.value=p.title;f.elements.description.value=p.description||"";
 f.elements.price.value=p.price;f.elements.category.value=p.category;f.elements.product_type.value=p.product_type;
 f.elements.stock.value=p.stock;document.getElementById("editing-id").value=id;window.scrollTo({top:0,behavior:"smooth"});
}
async function deleteProduct(id){
 if(!confirm("محصول حذف شود؟"))return;
 const {error}=await requireDb().from("products").delete().eq("id",id);
 if(error){toast(error.message,"error");return;}toast("محصول حذف شد.","success");loadMyProducts();
}
document.getElementById("product-form")?.addEventListener("submit",async e=>{
 e.preventDefault();
 try{
  const f=e.currentTarget,fd=new FormData(f),id=document.getElementById("editing-id").value;
  const image=await uploadProductImage(fd.get("image"),currentUser.id);
  const payload={seller_id:currentUser.id,title:fd.get("title"),description:fd.get("description"),
   price:Number(fd.get("price")),category:fd.get("category"),product_type:fd.get("product_type"),
   stock:fd.get("product_type")==="physical"?Number(fd.get("stock")||0):999,
   ...(image?{image_url:image}:{})};
  let result;
  if(id) result=await requireDb().from("products").update({...payload,status:"pending"}).eq("id",id);
  else result=await requireDb().from("products").insert(payload);
  if(result.error)throw result.error;
  toast("محصول ثبت شد و برای انتشار نیازمند تأیید مدیر است.","success");resetProductForm();loadMyProducts();
 }catch(err){toast(err.message,"error");}
});
document.getElementById("logout")?.addEventListener("click",async()=>{await requireDb().auth.signOut();location.href="index.html";});
initAccount();
