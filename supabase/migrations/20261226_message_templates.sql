-- Módulo de Templates de Mensagens do GDS CRM
-- Tabela: crm_message_templates
-- Isolamento por usuário via RLS usando (select auth.uid()) = user_id

create table if not exists public.crm_message_templates (
  id text primary key,
  user_id uuid not null default auth.uid(),
  title text not null,
  category text not null default 'Geral',
  channel text not null default '',
  niche text not null default '',
  body text not null,
  notes text not null default '',
  is_favorite boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_message_templates_user_cat
  on public.crm_message_templates (user_id, category, is_favorite desc, sort_order asc);

-- Row Level Security (RLS)
alter table public.crm_message_templates enable row level security;

drop policy if exists "crm_message_templates_owner_all" on public.crm_message_templates;
create policy "crm_message_templates_owner_all" on public.crm_message_templates
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
