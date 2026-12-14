-- Módulo de Recorrências (Assinaturas / Mensalidades) do GDS CRM
create table if not exists public.crm_recurrences (
  id text primary key,
  user_id uuid not null default auth.uid(),
  contact_id text,
  client_name text not null default '',
  product_id text references public.crm_products (id) on delete set null,
  product_name text not null default '',
  monthly_value numeric(12,2) not null default 0,
  billing_day integer not null default 10 check (billing_day >= 1 and billing_day <= 31),
  payment_method text not null default 'PIX',
  starts_on date not null,
  ends_on date,
  status text not null default 'Ativa',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_recurrences_user_id on public.crm_recurrences (user_id);
create index if not exists idx_crm_recurrences_contact_id on public.crm_recurrences (contact_id);

alter table public.crm_recurrences enable row level security;

drop policy if exists "crm_recurrences_owner_all" on public.crm_recurrences;
create policy "crm_recurrences_owner_all" on public.crm_recurrences
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Vínculo opcional de parcelas em crm_receivables com uma recorrência e mês de competência (YYYY-MM)
alter table public.crm_receivables
  add column if not exists recurrence_id text references public.crm_recurrences (id) on delete set null,
  add column if not exists competence_month text;

create index if not exists idx_crm_receivables_recurrence_id on public.crm_receivables (recurrence_id);
