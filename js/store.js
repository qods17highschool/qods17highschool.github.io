const grid = document.getElementById("product-grid");
const searchInput = document.getElementById("search");
const categorySelect = document.getElementById("category-filter");
let allProducts = [];
const initialQuery = new URLSearchParams(location.search).get("q");
if (initialQuery && searchInput) searchInput.value = initialQuery;

async function loadStore() {
  try {
    const { data, error } = await requireDb().from("products")
      .select("id,title,description,price,category,product_type,image_url,seller_name,created_at")
      .eq("status","approved").order("created_at",{ascending:false});
    if (error) throw error;
    allProducts = data || [];
    renderProducts();
  } catch (e) {
    grid.innerHTML = `<div class="empty-state">${escapeHtml(e.message)}</div>`;
  }
}
function renderProducts() {
  const q = (searchInput?.value || "").trim().toLowerCase();
  const cat = categorySelect?.value || "";
  const filtered = allProducts.filter(p =>
    (!cat || p.category === cat) &&
    (!q || `${p.title} ${p.description} ${p.category}`.toLowerCase().includes(q))
  );
  grid.innerHTML = filtered.length ? filtered.map(p => `
    <article class="product-card">
      <a href="product.html?id=${encodeURIComponent(p.id)}" class="product-image">
        ${p.image_url ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.title)}">` : `<span class="placeholder">قدس</span>`}
        <span class="tag">${p.product_type === "digital" ? "دیجیتال" : "فیزیکی"}</span>
      </a>
      <div class="product-info">
        <small>${escapeHtml(p.category || "متفرقه")}</small>
        <a class="product-title" href="product.html?id=${encodeURIComponent(p.id)}">${escapeHtml(p.title)}</a>
        <div class="seller-name">🏪 ${escapeHtml(p.seller_name || "هنرجوی هنرستان")}</div>
        <div class="product-bottom"><strong>${money(p.price)}</strong><a class="text-link" href="product.html?id=${encodeURIComponent(p.id)}">مشاهده</a></div>
      </div>
    </article>`).join("") : `<div class="empty-state">محصولی با این مشخصات پیدا نشد.</div>`;
}
searchInput?.addEventListener("input", renderProducts);
categorySelect?.addEventListener("change", renderProducts);
loadStore();
