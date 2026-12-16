-- A cada minuto o banco chama a API para tentar de novo os envios que deram erro passageiro.
-- O segredo fica no Vault (nome: interno_secret), nunca neste arquivo.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'processar-envios',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://leadranker.pachbann.com.br/api/interno/processar-envios',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'interno_secret')
    ),
    timeout_milliseconds := 60000
  );
  $$
);
