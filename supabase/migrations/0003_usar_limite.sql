-- Soma 1 ao uso da conta nesta hora, só se ainda couber. Devolve true se coube.
-- Fazer a conta dentro do banco evita que dois pedidos ao mesmo tempo passem os dois do limite.
create or replace function usar_limite(p_owner uuid, p_tipo text, p_janela timestamptz, p_max int)
returns boolean
language sql
security definer
set search_path = public
as $$
  with usado as (
    insert into limites_uso as l (owner_id, tipo, janela, quantidade)
    values (p_owner, p_tipo, p_janela, 1)
    on conflict (owner_id, tipo, janela)
      do update set quantidade = l.quantidade + 1
      where l.quantidade < p_max
    returning 1
  )
  select exists (select 1 from usado);
$$;

-- Só o servidor (chave de serviço) chama esta função.
revoke execute on function usar_limite(uuid, text, timestamptz, int) from public, anon, authenticated;
