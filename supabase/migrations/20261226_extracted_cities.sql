-- Controle de cidades extraídas e planejadas por nicho
-- Tabela: crm_extracted_cities
-- Isolamento por usuário via RLS usando (select auth.uid()) = user_id

create table if not exists public.crm_extracted_cities (
  id text primary key,
  user_id uuid not null default auth.uid(),
  niche text not null,
  city text not null,
  state text not null default '',
  status text not null default 'extracted',
  extracted_at text not null default '',
  leads_count integer not null default 0,
  source text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_extracted_cities_user_niche
  on public.crm_extracted_cities (user_id, niche, status, state, city);

-- Row Level Security (RLS)
alter table public.crm_extracted_cities enable row level security;

drop policy if exists "crm_extracted_cities_owner_all" on public.crm_extracted_cities;
create policy "crm_extracted_cities_owner_all" on public.crm_extracted_cities
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
