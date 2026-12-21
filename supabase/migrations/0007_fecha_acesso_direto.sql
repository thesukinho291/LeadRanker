-- Os dados do app passam pela API. O navegador usa só o login do Supabase.
revoke all privileges on all tables in schema public from anon, authenticated;
revoke all privileges on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all privileges on tables from anon, authenticated;
alter default privileges in schema public revoke all privileges on sequences from anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['perfis', 'leads', 'integracoes', 'envios', 'envio_tentativas',
                           'api_chaves', 'crm_teste_config', 'crm_teste_recebidos']
  loop
    execute format('drop policy "dono cria" on public.%I', t);
    execute format('drop policy "dono altera" on public.%I', t);
    execute format('drop policy "dono apaga" on public.%I', t);
  end loop;
end $$;

-- Cada envio e tentativa precisa ter o mesmo dono do registro ao qual pertence.
alter table public.leads add unique (id, owner_id);
alter table public.envios
  drop constraint envios_lead_id_fkey,
  add constraint envios_lead_id_fkey foreign key (lead_id, owner_id)
    references public.leads (id, owner_id) on delete cascade,
  add unique (id, owner_id),
  add column reservado_em timestamptz not null default now();

alter table public.envio_tentativas
  drop constraint envio_tentativas_envio_id_fkey,
  add constraint envio_tentativas_envio_id_fkey foreign key (envio_id, owner_id)
    references public.envios (id, owner_id) on delete cascade;

-- Reserva os envios vencidos ou interrompidos, pulando os que outro processo travou.
create or replace function public.pegar_envios_vencidos(limite int)
returns setof public.envios
language sql
security definer
set search_path = public
as $$
  update envios set status = 'pendente', reservado_em = now()
  where id in (
    select id from envios
    where (status = 'erro_aguardando' and proxima_tentativa_em <= now())
       or (status = 'pendente' and reservado_em < now() - interval '5 minutes')
    order by case when status = 'pendente' then reservado_em + interval '5 minutes'
                  else proxima_tentativa_em end, id
    limit limite
    for update skip locked
  )
  returning *;
$$;

revoke execute on function public.pegar_envios_vencidos(int) from public, anon, authenticated;

create table public.uso_global (
  tipo text not null,
  dia date not null,
  quantidade int not null,
  primary key (tipo, dia)
);

alter table public.uso_global enable row level security;

-- Soma um uso só se ainda couber no limite do dia.
create function public.usar_limite_global(p_tipo text, p_dia date, p_max int)
returns boolean
language sql
security definer
set search_path = public
as $$
  with usado as (
    insert into uso_global as u (tipo, dia, quantidade)
    select p_tipo, p_dia, 1 where p_max > 0
    on conflict (tipo, dia)
      do update set quantidade = u.quantidade + 1
      where u.quantidade < p_max
    returning 1
  )
  select exists (select 1 from usado);
$$;

revoke execute on function public.usar_limite_global(text, date, int) from public, anon, authenticated;
grant execute on function public.usar_limite_global(text, date, int) to service_role;
