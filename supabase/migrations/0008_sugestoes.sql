-- Sugestões de contato para revisão na API de leads.
alter table public.leads
  add column sugestoes jsonb not null default '[]'::jsonb;
