-- بازارچه مجازی هنرستان قدس | Supabase PostgreSQL
create extension if not exists pgcrypto;

do $$ begin
  create type public.user_role as enum ('buyer','seller','admin');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.product_status as enum ('pending','approved','rejected','archived');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.product_kind as enum ('physical','digital');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.order_status as enum ('pending','paid','processing','shipped','completed','cancelled');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  role public.user_role not null default 'buyer',
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id,full_name,phone)
  values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''),new.raw_user_meta_data->>'phone')
  on conflict(id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin'); $$;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check(length(title) between 2 and 120),
  description text not null default '',
  price numeric(14,0) not null check(price >= 0),
  category text not null default 'سایر',
  product_type public.product_kind not null default 'physical',
  stock integer not null default 0 check(stock >= 0),
  image_url text,
  digital_file_path text,
  status public.product_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles(id),
  total_amount numeric(14,0) not null check(total_amount >= 0),
  status public.order_status not null default 'pending',
  created_at timestamptz not null default now()
);
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  seller_id uuid not null references public.profiles(id),
  product_title text not null,
  unit_price numeric(14,0) not null check(unit_price >= 0),
  quantity integer not null check(quantity > 0),
  created_at timestamptz not null default now()
);

create index if not exists products_status_created_idx on public.products(status,created_at desc);
create index if not exists products_seller_idx on public.products(seller_id);
create index if not exists order_buyer_idx on public.orders(buyer_id,created_at desc);
create index if not exists order_items_seller_idx on public.order_items(seller_id);

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "profiles visible to authenticated" on public.profiles;
create policy "users see own profile and admins see all" on public.profiles for select to authenticated using (id=auth.uid() or public.is_admin());
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid() and role=(select p.role from public.profiles p where p.id=auth.uid()));
-- No client insert or role update policy: trigger creates profile; role changes are administrative SQL only.

drop policy if exists "public can view approved products" on public.products;
create policy "public can view approved products" on public.products for select to anon,authenticated using (status='approved' or seller_id=auth.uid() or public.is_admin());
drop policy if exists "seller inserts own pending products" on public.products;
create policy "seller inserts own pending products" on public.products for insert to authenticated with check (seller_id=auth.uid() and status='pending' and exists(select 1 from public.profiles where id=auth.uid() and role='seller'));
drop policy if exists "seller updates own products" on public.products;
create policy "seller updates own products" on public.products for update to authenticated using (seller_id=auth.uid() or public.is_admin()) with check ((seller_id=auth.uid() and status in ('pending','archived')) or public.is_admin());
drop policy if exists "seller deletes own products" on public.products;
create policy "seller deletes own products" on public.products for delete to authenticated using (seller_id=auth.uid() or public.is_admin());

drop policy if exists "buyer views own orders admin views all" on public.orders;
create policy "buyer views own orders admin views all" on public.orders for select to authenticated using (buyer_id=auth.uid() or public.is_admin());
drop policy if exists "buyer creates own order" on public.orders;
create policy "buyer creates own order" on public.orders for insert to authenticated with check (buyer_id=auth.uid() and status='pending');
drop policy if exists "admin updates orders" on public.orders;
create policy "admin updates orders" on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "buyer views own order items seller sees own items admin sees all" on public.order_items;
create policy "buyer views own order items seller sees own items admin sees all" on public.order_items for select to authenticated using (
  seller_id=auth.uid() or public.is_admin() or exists(select 1 from public.orders o where o.id=order_id and o.buyer_id=auth.uid())
);
drop policy if exists "buyer creates items in own pending order" on public.order_items;
create policy "buyer creates items in own pending order" on public.order_items for insert to authenticated with check (
  exists(select 1 from public.orders o where o.id=order_id and o.buyer_id=auth.uid() and o.status='pending')
  and exists(select 1 from public.products p where p.id=product_id and p.status='approved' and p.seller_id=order_items.seller_id)
);

-- تصاویر محصولات: bucket عمومی؛ فقط فروشنده در پوشه UUID خودش آپلود می‌کند.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('product-images','product-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
drop policy if exists "public reads product images" on storage.objects;
create policy "public reads product images" on storage.objects for select using (bucket_id='product-images');
drop policy if exists "seller uploads own product images" on storage.objects;
create policy "seller uploads own product images" on storage.objects for insert to authenticated
with check (bucket_id='product-images' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "seller updates own product images" on storage.objects;
create policy "seller updates own product images" on storage.objects for update to authenticated
using (bucket_id='product-images' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='product-images' and (storage.foldername(name))[1]=auth.uid()::text);

-- دسترسی سطح جدول برای API؛ RLS بالا مشخص می‌کند هر نقش دقیقاً چه ردیف‌هایی را می‌بیند/تغییر می‌دهد.
grant usage on schema public to anon, authenticated;
grant select on public.products to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.products, public.orders, public.order_items to authenticated;

-- درخواست فروشندگی: هر کاربر خریدار است؛ با تأیید مدیر، نقش او فروشنده می‌شود.
do $$ begin
  create type public.seller_request_status as enum ('pending','approved','rejected');
exception when duplicate_object then null; end $$;

create table if not exists public.seller_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  shop_name text not null check(length(shop_name) between 2 and 80),
  description text not null default '',
  phone text,
  status public.seller_request_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists seller_requests_status_created_idx on public.seller_requests(status,created_at);

alter table public.seller_requests enable row level security;
drop policy if exists "users see own seller request and admins see all" on public.seller_requests;
create policy "users see own seller request and admins see all" on public.seller_requests
  for select to authenticated using (user_id=auth.uid() or public.is_admin());
drop policy if exists "buyers create own seller request" on public.seller_requests;
create policy "buyers create own seller request" on public.seller_requests
  for insert to authenticated with check (
    user_id=auth.uid() and status='pending'
    and exists(select 1 from public.profiles where id=auth.uid() and role='buyer')
  );
drop policy if exists "users resubmit rejected seller request" on public.seller_requests;
create policy "users resubmit rejected seller request" on public.seller_requests
  for update to authenticated
  using (user_id=auth.uid() and status='rejected')
  with check (user_id=auth.uid() and status='pending');
grant select, insert, update on public.seller_requests to authenticated;

-- تأیید/رد فقط توسط مدیر؛ نقش کاربر هم در همان تراکنش عوض می‌شود.
create or replace function public.review_seller_request(request_id uuid, approve boolean)
returns void language plpgsql security definer set search_path=public
as $$
declare target_user uuid;
begin
  if not public.is_admin() then
    raise exception 'فقط مدیر می‌تواند درخواست فروشندگی را بررسی کند';
  end if;
  update public.seller_requests
     set status = case when approve then 'approved'::public.seller_request_status else 'rejected'::public.seller_request_status end,
         reviewed_at = now(), updated_at = now()
   where id = request_id and status = 'pending'
   returning user_id into target_user;
  if target_user is null then
    raise exception 'درخواست در انتظار بررسی پیدا نشد';
  end if;
  if approve then
    update public.profiles set role='seller' where id=target_user;
  end if;
end; $$;
revoke all on function public.review_seller_request(uuid, boolean) from public, anon;
grant execute on function public.review_seller_request(uuid, boolean) to authenticated;

-- مدیر از داخل سایت نقش کاربرها را عوض می‌کند (خریدار/فروشنده/مدیر).
-- مدیر نمی‌تواند نقش خودش را عوض کند تا دسترسی مدیریت را از دست ندهد.
create or replace function public.admin_set_user_role(target_user uuid, new_role public.user_role)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'only admin can change roles';
  end if;
  if target_user = auth.uid() then
    raise exception 'admin cannot change own role';
  end if;
  update public.profiles set role = new_role where id = target_user;
  if not found then
    raise exception 'user not found';
  end if;
end;
$$;
revoke all on function public.admin_set_user_role(uuid, public.user_role) from public, anon;
grant execute on function public.admin_set_user_role(uuid, public.user_role) to authenticated;

-- موجودی بی‌نهایت و محتوای آموزشی محصول دیجیتال (قسمت‌های آپارات + فایل‌ها)
alter table public.products add column if not exists stock_unlimited boolean not null default false;
update public.products set stock_unlimited = true where product_type = 'digital';

create or replace function public.can_access_digital_product(target_product uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select public.is_admin()
    or exists(select 1 from public.products p where p.id = target_product and p.seller_id = auth.uid())
    or exists(
      select 1 from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.product_id = target_product and o.buyer_id = auth.uid()
        and o.status in ('paid','processing','shipped','completed')
    );
$$;
revoke all on function public.can_access_digital_product(uuid) from public, anon;
grant execute on function public.can_access_digital_product(uuid) to authenticated;

create table if not exists public.product_digital_contents (
  product_id uuid primary key references public.products(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  aparat_links text not null default '',
  episodes jsonb not null default '[]'::jsonb,
  files jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.product_digital_contents enable row level security;
drop policy if exists "digital content visible to owner admin and buyers" on public.product_digital_contents;
create policy "digital content visible to owner admin and buyers" on public.product_digital_contents
  for select to authenticated using (public.can_access_digital_product(product_id));
drop policy if exists "seller manages own digital content" on public.product_digital_contents;
create policy "seller manages own digital content" on public.product_digital_contents
  for all to authenticated
  using (seller_id = auth.uid() or public.is_admin())
  with check ((seller_id = auth.uid() and exists(select 1 from public.products p where p.id = product_id and p.seller_id = auth.uid())) or public.is_admin());
grant select, insert, update, delete on public.product_digital_contents to authenticated;

insert into storage.buckets(id,name,public,file_size_limit)
values('product-files','product-files',false,52428800)
on conflict(id) do update set public=false, file_size_limit=52428800;

drop policy if exists "seller uploads own product files" on storage.objects;
create policy "seller uploads own product files" on storage.objects for insert to authenticated
  with check (bucket_id='product-files' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "product files readable with access" on storage.objects;
create policy "product files readable with access" on storage.objects for select to authenticated
  using (bucket_id='product-files' and public.can_access_digital_product(((storage.foldername(name))[2])::uuid));
drop policy if exists "seller updates own product files" on storage.objects;
create policy "seller updates own product files" on storage.objects for update to authenticated
  using (bucket_id='product-files' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "seller deletes own product files" on storage.objects;
create policy "seller deletes own product files" on storage.objects for delete to authenticated
  using (bucket_id='product-files' and (storage.foldername(name))[1] = auth.uid()::text);

-- تنظیمات قابل ویرایش سایت توسط مدیر: بنرها، عکس‌ها و متن‌ها
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
drop policy if exists "site settings are public" on public.site_settings;
create policy "site settings are public" on public.site_settings
  for select to anon, authenticated using (true);
drop policy if exists "admin manages site settings" on public.site_settings;
create policy "admin manages site settings" on public.site_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

-- نام فروشنده روی محصول + نظرات کاربران با تأیید مدیر
alter table public.products add column if not exists seller_name text;
update public.products p set seller_name=coalesce(
 (select sr.shop_name from public.seller_requests sr where sr.user_id=p.seller_id),
 (select pr.full_name from public.profiles pr where pr.id=p.seller_id),'هنرجوی هنرستان')
where p.seller_name is null;

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  author_name text not null,
  rating int not null default 5 check (rating between 1 and 5),
  body text not null check (char_length(body) between 2 and 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
alter table public.comments enable row level security;
drop policy if exists "approved comments are public" on public.comments;
create policy "approved comments are public" on public.comments for select
  using (status='approved' or user_id=auth.uid() or public.is_admin());
drop policy if exists "users insert own pending comments" on public.comments;
create policy "users insert own pending comments" on public.comments for insert to authenticated
  with check (user_id=auth.uid() and status='pending');
drop policy if exists "admin manages comments" on public.comments;
create policy "admin manages comments" on public.comments for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin deletes comments" on public.comments;
create policy "admin deletes comments" on public.comments for delete to authenticated
  using (public.is_admin());
grant select on public.comments to anon, authenticated;
grant insert, update, delete on public.comments to authenticated;

-- محصولات نمونه (فروشنده: کاربر تستِ فروشنده‌شده)
insert into public.products (seller_id,seller_name,title,description,price,stock,stock_unlimited,category,product_type,status,image_url)
select pr.id,'پکیج های آموزشی مهندس صادقی',v.title,v.description,v.price,v.stock,v.unlimited,v.category,v.ptype::public.product_kind,'approved'::public.product_status,v.image
from public.profiles pr
cross join (values
 ('جزوه کامل ریاضی دهم ـ دست‌نویس رنگی','جزوه فصل‌به‌فصل ریاضی دهم با مثال‌های حل‌شده و نکته‌های امتحانی، مناسب شب امتحان.',85000,0,true,'آموزشی و دیجیتال','digital','https://fxobfercrerjyozoqswb.supabase.co/storage/v1/object/public/product-images/d3b3e221-038b-42e9-9d70-6f47e0ff2d89/sample-math.webp'),
 ('دوره آموزش پایتون از صفر برای هنرجویان','شروع برنامه‌نویسی با پایتون با مثال‌های ساده و پروژه‌های کوچک هنرستانی.',180000,0,true,'آموزشی و دیجیتال','digital','https://fxobfercrerjyozoqswb.supabase.co/storage/v1/object/public/product-images/d3b3e221-038b-42e9-9d70-6f47e0ff2d89/sample-python.webp'),
 ('جزوه فیزیک یازدهم ـ فرمول‌ها و تست‌ها','خلاصه فرمول‌ها، شکل‌ها و تست‌های مهم فیزیک یازدهم در یک جزوه جمع‌وجور.',75000,0,true,'آموزشی و دیجیتال','digital','https://fxobfercrerjyozoqswb.supabase.co/storage/v1/object/public/product-images/d3b3e221-038b-42e9-9d70-6f47e0ff2d89/sample-physics.webp'),
 ('جاکلیدی چوبی دست‌ساز با حکاکی','جاکلیدی چوبی ساخته هنرجویان رشته صنایع چوب، با حکاکی اسم دلخواه.',45000,20,false,'صنایع دستی','physical','https://fxobfercrerjyozoqswb.supabase.co/storage/v1/object/public/product-images/d3b3e221-038b-42e9-9d70-6f47e0ff2d89/sample-keychain.webp'),
 ('ماگ چاپی با طرح هندسی ایرانی','ماگ سرامیکی با طرح‌های هندسی ایرانی، چاپ ثابت و قابل شست‌وشو.',95000,15,false,'هنری','physical','https://fxobfercrerjyozoqswb.supabase.co/storage/v1/object/public/product-images/d3b3e221-038b-42e9-9d70-6f47e0ff2d89/sample-mug.webp'),
 ('چراغ مطالعه چوبی دست‌ساز','چراغ رومیزی چوبی دست‌ساز با نور گرم، ساخته کارگاه هنرستان.',320000,5,false,'صنایع دستی','physical','https://fxobfercrerjyozoqswb.supabase.co/storage/v1/object/public/product-images/d3b3e221-038b-42e9-9d70-6f47e0ff2d89/sample-lamp.webp')
) as v(title,description,price,stock,unlimited,category,ptype,image)
where pr.phone='09126961335'
and not exists (select 1 from public.products p where p.title=v.title);

-- نظرات نمونه تأییدشده
insert into public.comments (product_id,author_name,rating,body,status)
select p.id,v.author,v.rating,v.body,'approved'
from public.products p
join (values
 ('جزوه کامل ریاضی دهم ـ دست‌نویس رنگی','امیررضا ـ دهم ریاضی',5,'جزوه خیلی مرتب و رنگیه، شب امتحان نجاتم داد. مثال‌هاش دقیقاً شبیه سؤال‌های معلمه.'),
 ('جزوه کامل ریاضی دهم ـ دست‌نویس رنگی','محمد ـ دهم تجربی',4,'توضیحاتش ساده و قابل فهمه، فقط ای کاش فصل آخر تست بیشتری داشت.'),
 ('دوره آموزش پایتون از صفر برای هنرجویان','کیان ـ یازدهم کامپیوتر',5,'از صفر شروع کردم و الان خودم برنامه کوچیک می‌نویسم. آموزشش قدم‌به‌قدم و واضحه.'),
 ('دوره آموزش پایتون از صفر برای هنرجویان','آرش ـ دهم کامپیوتر',5,'مثال‌ها کاربردیه و خسته‌کننده نیست. برای شروع برنامه‌نویسی عالیه.'),
 ('جاکلیدی چوبی دست‌ساز با حکاکی','رضا ـ دوازدهم صنایع چوب',5,'کیفیت چوب و حکاکیش خیلی خوبه، برای هدیه هم گرفتم.'),
 ('ماگ چاپی با طرح هندسی ایرانی','سجاد ـ یازدهم گرافیک',4,'طرحش قشنگه و چاپش بعد از چند بار شستن هم ثابت مونده.'),
 ('چراغ مطالعه چوبی دست‌ساز','علی ـ دوازدهم برق',5,'نورش برای مطالعه عالیه و ساختش خیلی تمیزه. ارزش خرید داره.'),
 ('جزوه فیزیک یازدهم ـ فرمول‌ها و تست‌ها','حسین ـ یازدهم تجربی',5,'فرمول‌ها دسته‌بندی شدن و مرور قبل امتحان خیلی راحت شده.')
) as v(title,author,rating,body) on v.title=p.title
where not exists (select 1 from public.comments c where c.product_id=p.id and c.author_name=v.author and c.body=v.body);
