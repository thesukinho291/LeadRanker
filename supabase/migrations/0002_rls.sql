-- RLS: no navegador, cada usuário só enxerga as próprias linhas.
-- As tabelas sem dono ficam com RLS ligado e nenhuma regra: só o servidor (chave de serviço) acessa.
do $$
declare t text;
begin
  foreach t in array array['perfis', 'leads', 'integracoes', 'envios', 'envio_tentativas',
                           'api_chaves', 'crm_teste_config', 'crm_teste_recebidos']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "dono le" on %I for select using (owner_id = auth.uid())', t);
    execute format('create policy "dono cria" on %I for insert with check (owner_id = auth.uid())', t);
    execute format('create policy "dono altera" on %I for update using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
    execute format('create policy "dono apaga" on %I for delete using (owner_id = auth.uid())', t);
  end loop;
end $$;

alter table cache_geocode enable row level security;
alter table cache_busca enable row level security;
alter table limites_uso enable row level security;
