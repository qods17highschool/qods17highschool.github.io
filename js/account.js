const accountRoot=document.getElementById("account-content");
let currentUser, profile, sellerRequest=null, currentShopName="", currentProfileName="";
async function initAccount(){
 try{
  currentUser=await getSessionUser(); profile=await getProfile(currentUser.id);
  currentProfileName=profile.full_name||"";
  const {data:shopReq}=await requireDb().from("seller_requests").select("shop_name").eq("user_id",currentUser.id).maybeSingle();
  currentShopName=shopReq?.shop_name||"";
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
 const {data,error}=await requireDb().from("orders").select("id,total_amount,status,created_at,order_items(product_id,product_title,quantity,unit_price,products(product_type))").eq("buyer_id",currentUser.id).order("created_at",{ascending:false});
 if(error) throw error;
 document.getElementById("my-orders").innerHTML=data.length?data.map(o=>`<div class="order-card"><div><strong>سفارش ${o.id.slice(0,8)}</strong><small>${new Date(o.created_at).toLocaleDateString("fa-IR")}</small></div><p>${o.order_items.map(i=>`${escapeHtml(i.product_title)} × ${i.quantity}`).join("، ")}</p>${o.order_items.filter(i=>i.products?.product_type==="digital"&&i.product_id).map(i=>`<a class="btn btn-primary btn-small" href="course.html?id=${i.product_id}">مشاهده دوره</a>`).join(" ")}<b>${money(o.total_amount)}</b><span class="status">${escapeHtml(o.status)}</span></div>`).join(""):"<p class='muted'>هنوز سفارشی ثبت نکرده‌اید.</p>";
}
async function loadMyProducts(){
 const {data,error}=await requireDb().from("products").select("*").eq("seller_id",currentUser.id).order("created_at",{ascending:false});
 if(error) throw error;
 document.getElementById("my-products").innerHTML=data.map(p=>`<div class="manage-row"><div><b>${escapeHtml(p.title)}</b><small>${money(p.price)} · وضعیت: ${escapeHtml(p.status)}</small></div><button class="btn btn-light btn-small" data-edit="${p.id}">ویرایش</button><button class="btn btn-danger btn-small" data-delete="${p.id}">حذف</button></div>`).join("")||"<p class='muted'>محصولی ثبت نکرده‌اید.</p>";
 document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editProduct(b.dataset.edit,data.find(p=>p.id===b.dataset.edit)));
 document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>deleteProduct(b.dataset.delete));
}
function resetProductForm(){const f=document.getElementById("product-form");f.reset();document.getElementById("editing-id").value="";
 resolvedEpisodes=[];existingDigitalFiles=[];delete stockUnlimited.dataset.touched;renderEpisodesPreview();renderExistingFiles();formatPriceInput();syncProductFormSections();updateImagePreview();}
async function editProduct(id,p){
 const f=document.getElementById("product-form"); f.elements.title.value=p.title;f.elements.description.value=p.description||"";
 f.elements.price.value=p.price;formatPriceInput();f.elements.category.value=p.category;f.elements.product_type.value=p.product_type;
 f.elements.stock.value=p.stock;stockUnlimited.checked=!!p.stock_unlimited;stockUnlimited.dataset.touched="1";
 document.getElementById("editing-id").value=id;syncProductFormSections();
 document.getElementById("image-url").value=p.image_url||"";updateImagePreview();
 resolvedEpisodes=[];existingDigitalFiles=[];document.getElementById("aparat-links").value="";document.getElementById("direct-links").value="";
 if(p.product_type==="digital"){
  const {data:content}=await requireDb().from("product_digital_contents").select("*").eq("product_id",id).maybeSingle();
  if(content){document.getElementById("aparat-links").value=content.aparat_links||"";
   const all=content.episodes||[];
   resolvedEpisodes=all.filter(ep=>ep.type!=="direct");existingDigitalFiles=content.files||[];
   document.getElementById("direct-links").value=all.filter(ep=>ep.type==="direct")
    .map(ep=>`${ep.title} | ${ep.url}`).join("\n");}
 }
 renderEpisodesPreview();renderExistingFiles();
 window.scrollTo({top:0,behavior:"smooth"});
}
async function deleteProduct(id){
 if(!confirm("محصول حذف شود؟"))return;
 const {error}=await requireDb().from("products").delete().eq("id",id);
 if(error){toast(error.message,"error");return;}toast("محصول حذف شد.","success");loadMyProducts();
}
document.getElementById("product-form")?.addEventListener("submit",async e=>{
 e.preventDefault();
 const submitButton=e.currentTarget.querySelector('button[type="submit"],button:not([type])');
 if(submitButton){submitButton.disabled=true;submitButton.textContent="در حال ذخیره…";}
 try{
  const f=e.currentTarget,fd=new FormData(f),id=document.getElementById("editing-id").value;
  const imageLink=(fd.get("image_url")||"").trim();
  if(imageLink&&!/^https?:\/\//i.test(imageLink))throw new Error("لینک عکس باید با http یا https شروع شود.");
  const image=await uploadProductImage(fd.get("image"),currentUser.id)||imageLink||null;
  const isDigital=fd.get("product_type")==="digital";
  const unlimited=stockUnlimited.checked;
  const payload={seller_id:currentUser.id,seller_name:currentShopName||currentProfileName||"هنرجوی هنرستان",title:fd.get("title"),description:fd.get("description"),
   price:parsePrice(fd.get("price")),category:fd.get("category"),product_type:fd.get("product_type"),
   stock:unlimited?0:Number(fd.get("stock")||0),stock_unlimited:unlimited,
   image_url:image};
  if(!payload.price)throw new Error("قیمت محصول را وارد کن.");
  let productId=id;
  if(id){const result=await requireDb().from("products").update({...payload,status:"pending"}).eq("id",id);
   if(result.error)throw result.error;}
  else{const result=await requireDb().from("products").insert(payload).select("id").single();
   if(result.error)throw result.error;productId=result.data.id;}
  if(isDigital){
   const links=document.getElementById("aparat-links").value.trim();
   const episodes=[...(links?await resolveAparatLinks():[]),...parseDirectLinks()];
   const files=[...existingDigitalFiles];
   for(const file of document.getElementById("digital-files").files){
    if(file.size>50*1024*1024)throw new Error(`حجم فایل ${file.name} بیشتر از ۵۰ مگابایت است.`);
    const safe=file.name.replace(/[^\w.\-\u0600-\u06FF ]/g,"_");
    const path=`${currentUser.id}/${productId}/${crypto.randomUUID()}-${safe}`;
    const upload=await requireDb().storage.from("product-files").upload(path,file,{upsert:false});
    if(upload.error)throw upload.error;
    files.push({name:file.name,path,size:file.size});
   }
   const content=await requireDb().from("product_digital_contents").upsert({
    product_id:productId,seller_id:currentUser.id,aparat_links:links,episodes,files,updated_at:new Date().toISOString()});
   if(content.error)throw content.error;
  }
  toast("محصول ثبت شد و برای انتشار نیازمند تأیید مدیر است.","success");resetProductForm();loadMyProducts();
 }catch(err){toast(err.message,"error");}
 finally{if(submitButton){submitButton.disabled=false;submitButton.textContent="ذخیره محصول";}}
});
document.getElementById("logout")?.addEventListener("click",async()=>{await requireDb().auth.signOut();location.href="index.html";});

// --- قیمت با جداکننده هزارگان: 35000 -> 35,000 تومان ---
const priceInput=document.getElementById("price-input");
const parsePrice=value=>Number(String(value||"").replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[^0-9]/g,"")||0);
function formatPriceInput(){
 if(!priceInput)return;
 const value=parsePrice(priceInput.value);
 priceInput.value=value?value.toLocaleString("en-US"):"";
 document.getElementById("price-hint").textContent=value?money(value):"";
}
priceInput?.addEventListener("input",formatPriceInput);

// --- موجودی بی‌نهایت و بخش محصول دیجیتال ---
const productTypeSelect=document.querySelector('[name="product_type"]');
const stockInput=document.getElementById("stock-input");
const stockUnlimited=document.getElementById("stock-unlimited");
function syncProductFormSections(){
 const digital=productTypeSelect?.value==="digital";
 document.getElementById("digital-section").hidden=!digital;
 if(digital&&!stockUnlimited.dataset.touched)stockUnlimited.checked=true;
 stockInput.disabled=stockUnlimited.checked;
 stockInput.placeholder=stockUnlimited.checked?"∞":"";
}
productTypeSelect?.addEventListener("change",syncProductFormSections);
stockUnlimited?.addEventListener("change",()=>{stockUnlimited.dataset.touched="1";syncProductFormSections();});

// --- خواندن قسمت‌های آپارات از لینک پلی‌لیست یا چند لینک ویدیو ---
let resolvedEpisodes=[],existingDigitalFiles=[];
async function resolveAparatLinks(){
 const links=document.getElementById("aparat-links").value.trim();
 if(!links){resolvedEpisodes=[];renderEpisodesPreview();return [];}
 const {data,error}=await requireDb().functions.invoke("aparat-resolve",{body:{links}});
 if(error)throw new Error("خواندن لینک آپارات ناموفق بود؛ لینک را بررسی کن.");
 if(data?.error)throw new Error(data.error);
 resolvedEpisodes=data.episodes||[];
 renderEpisodesPreview(data.title);
 return resolvedEpisodes;
}
function renderEpisodesPreview(title=""){
 const box=document.getElementById("episodes-preview");
 if(!resolvedEpisodes.length){box.innerHTML="";return;}
 box.innerHTML=`<b>${escapeHtml(title||"قسمت‌های دوره")} (${resolvedEpisodes.length.toLocaleString("fa-IR")} قسمت)</b>`+
  resolvedEpisodes.map((ep,i)=>`<div class="manage-row"><div><b>${(i+1).toLocaleString("fa-IR")}. ${escapeHtml(ep.title||"")}</b></div></div>`).join("");
}
document.getElementById("resolve-aparat")?.addEventListener("click",async()=>{
 try{toast("در حال خواندن قسمت‌ها از آپارات…");await resolveAparatLinks();toast("قسمت‌ها دریافت شد.","success");}
 catch(err){toast(err.message,"error");}
});
function parseDirectLinks(){
 return document.getElementById("direct-links").value.split("\n").map(line=>line.trim()).filter(Boolean).map((line,i)=>{
  const parts=line.split("|").map(x=>x.trim());
  const url=parts.length>1?parts[parts.length-1]:parts[0];
  const title=parts.length>1?parts.slice(0,-1).join(" | "):`قسمت ${(i+1).toLocaleString("fa-IR")}`;
  if(!/^https?:\/\//i.test(url))throw new Error(`لینک مستقیم ویدیو درست نیست: ${line}`);
  return {type:"direct",title,url,duration:0,poster:""};
 });
}
function renderExistingFiles(){
 document.getElementById("existing-files").innerHTML=existingDigitalFiles.length
  ?"<small class='muted'>فایل‌های فعلی: "+existingDigitalFiles.map(f=>escapeHtml(f.name)).join("، ")+"</small>":"";
}

const imageUrlInput=document.getElementById("image-url");
function updateImagePreview(){
 const preview=document.getElementById("image-preview"),url=imageUrlInput?.value.trim();
 if(preview){preview.hidden=!url;if(url)preview.src=url;}
}
imageUrlInput?.addEventListener("input",updateImagePreview);
document.querySelector('[name="image"]')?.addEventListener("change",e=>{
 const file=e.target.files[0],preview=document.getElementById("image-preview");
 if(file&&preview){preview.src=URL.createObjectURL(file);preview.hidden=false;}
});
syncProductFormSections();
initAccount();
