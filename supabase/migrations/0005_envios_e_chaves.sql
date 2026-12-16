-- Chave de API criada na demonstração continua presa às regras da demonstração.
alter table api_chaves add column anonimo boolean not null default false;

-- Cabeçalhos de cada tentativa (com a assinatura cortada), para mostrar na tela de integração.
alter table envio_tentativas add column cabecalhos jsonb;

-- Pega os envios com nova tentativa vencida e já marca como 'pendente'.
-- "for update skip locked": se dois processos rodarem ao mesmo tempo, o segundo pula
-- as linhas que o primeiro já travou. Assim o mesmo envio não é entregue duas vezes.
create or replace function pegar_envios_vencidos(limite int)
returns setof envios
language sql
security definer
set search_path = public
as $$
  update envios set status = 'pendente'
  where id in (
    select id from envios
    where status = 'erro_aguardando' and proxima_tentativa_em <= now()
    order by proxima_tentativa_em
    limit limite
    for update skip locked
  )
  returning *;
$$;

-- Só o servidor (chave de serviço) chama. O navegador não.
revoke execute on function pegar_envios_vencidos(int) from public, anon, authenticated;
