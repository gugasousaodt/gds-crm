-- Módulo Financeiro e Comercial do GDS CRM
-- Tabelas: crm_products, crm_product_prices, crm_monthly_goals, crm_sales, crm_receivables, crm_expenses
-- Isolamento por usuário via RLS usando (select auth.uid()) = user_id

create table if not exists public.crm_products (
  id text primary key,
  user_id uuid not null default auth.uid(),
  code text not null,
  name text not null,
  category text not null default 'Serviço digital',
  active boolean not null default true,
  reference_margin numeric(6,4) not null default 1.0,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_products_user_id on public.crm_products (user_id);

create table if not exists public.crm_product_prices (
  id text primary key,
  user_id uuid not null default auth.uid(),
  product_id text not null references public.crm_products (id) on delete cascade,
  starts_on date not null,
  ends_on date,
  list_price numeric(12,2) not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_crm_product_prices_user_id on public.crm_product_prices (user_id);
create index if not exists idx_crm_product_prices_product_id on public.crm_product_prices (product_id);

create table if not exists public.crm_monthly_goals (
  id text primary key,
  user_id uuid not null default auth.uid(),
  month_key text not null,
  product_id text not null references public.crm_products (id) on delete cascade,
  target_quantity numeric(10,2) not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, month_key, product_id)
);

create index if not exists idx_crm_monthly_goals_user_month on public.crm_monthly_goals (user_id, month_key);
create index if not exists idx_crm_monthly_goals_product_id on public.crm_monthly_goals (product_id);

create table if not exists public.crm_sales (
  id text primary key,
  user_id uuid not null default auth.uid(),
  code text not null,
  contact_id text,
  client_name text not null default '',
  product_id text references public.crm_products (id) on delete set null,
  product_name text not null default '',
  sale_date date not null,
  quantity numeric(10,2) not null default 1,
  list_price numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  surcharge numeric(12,2) not null default 0,
  total_value numeric(12,2) not null default 0,
  channel text not null default '',
  status text not null default 'Fechada',
  expected_delivery_date date,
  delivered_at date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_sales_user_date on public.crm_sales (user_id, sale_date desc);
create index if not exists idx_crm_sales_contact_id on public.crm_sales (contact_id);
create index if not exists idx_crm_sales_product_id on public.crm_sales (product_id);

create table if not exists public.crm_receivables (
  id text primary key,
  user_id uuid not null default auth.uid(),
  sale_id text references public.crm_sales (id) on delete cascade,
  installment_label text not null default 'Integral',
  due_date date not null,
  expected_amount numeric(12,2) not null default 0,
  received_date date,
  received_amount numeric(12,2) not null default 0,
  card_fee numeric(12,2) not null default 0,
  payment_method text not null default 'PIX',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_receivables_user_due on public.crm_receivables (user_id, due_date);
create index if not exists idx_crm_receivables_sale_id on public.crm_receivables (sale_id);

create table if not exists public.crm_expenses (
  id text primary key,
  user_id uuid not null default auth.uid(),
  expense_date date not null,
  due_date date,
  category text not null default 'Outros',
  description text not null default '',
  expense_type text not null default 'Operacional fixa',
  sale_id text references public.crm_sales (id) on delete set null,
  amount numeric(12,2) not null default 0,
  paid_date date,
  paid_amount numeric(12,2) not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_expenses_user_date on public.crm_expenses (user_id, expense_date desc);
create index if not exists idx_crm_expenses_sale_id on public.crm_expenses (sale_id);

-- Row Level Security (RLS)
alter table public.crm_products enable row level security;
alter table public.crm_product_prices enable row level security;
alter table public.crm_monthly_goals enable row level security;
alter table public.crm_sales enable row level security;
alter table public.crm_receivables enable row level security;
alter table public.crm_expenses enable row level security;

drop policy if exists "crm_products_owner_all" on public.crm_products;
create policy "crm_products_owner_all" on public.crm_products
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "crm_product_prices_owner_all" on public.crm_product_prices;
create policy "crm_product_prices_owner_all" on public.crm_product_prices
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "crm_monthly_goals_owner_all" on public.crm_monthly_goals;
create policy "crm_monthly_goals_owner_all" on public.crm_monthly_goals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "crm_sales_owner_all" on public.crm_sales;
create policy "crm_sales_owner_all" on public.crm_sales
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "crm_receivables_owner_all" on public.crm_receivables;
create policy "crm_receivables_owner_all" on public.crm_receivables
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "crm_expenses_owner_all" on public.crm_expenses;
create policy "crm_expenses_owner_all" on public.crm_expenses
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
