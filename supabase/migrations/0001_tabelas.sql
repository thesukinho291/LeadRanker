-- Tabelas do LeadRanker. Toda tabela de conta tem owner_id ligado ao usuário do Supabase Auth
-- (conta real ou anônima da demonstração). Apagar o usuário apaga os dados dele em cascata.

create table perfis (
  owner_id uuid primary key references auth.users on delete cascade,
  nome text not null default '',
  empresa text not null default '',
  oferta text not null default '',
  cidade text not null default '',
  exemplos_texto text not null default '',
  atualizado_em timestamptz not null default now()
);

create table leads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  osm_type text not null check (osm_type in ('node', 'way', 'relation')),
  osm_id bigint not null,
  nome text not null,
  telefone text,
  whatsapp text,
  site text not null default '',
  instagram text not null default '',
  endereco text not null default '',
  cidade text not null default '',
  nicho text not null default '',
  lat double precision not null default 0,
  lon double precision not null default 0,
  osm_editado_em timestamptz,
  osm_versao int,
  campos_preenchidos_osm int not null default 0,
  rede boolean not null default false,
  motivo_rede text not null default '',
  duplicado_de uuid references leads on delete set null,
  nota int not null default 0,
  nota_partes jsonb not null default '{}',
  classificacao text not null default 'frio' check (classificacao in ('quente', 'bom', 'medio', 'frio')),
  motivos text[] not null default '{}',
  confianca jsonb not null default '{}',
  editados text[] not null default '{}',
  site_analise jsonb,
  ia jsonb,
  mensagem text not null default '',
  etapa text not null default 'novo' check (etapa in ('novo', 'contatado', 'respondeu', 'fechou', 'perdido')),
  ultimo_contato_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (owner_id, osm_type, osm_id)
);
create index leads_dono_nota on leads (owner_id, nota desc);

create table integracoes (
  owner_id uuid primary key references auth.users on delete cascade,
  webhook_url text not null default '',
  segredo text not null,
  atualizado_em timestamptz not null default now()
);

create table envios (
  id uuid primary key default gen_random_uuid(), -- também é a chave de idempotência
  owner_id uuid not null references auth.users on delete cascade,
  lead_id uuid not null references leads on delete cascade,
  status text not null default 'pendente'
    check (status in ('pendente', 'enviado', 'erro_aguardando', 'erro_definitivo', 'desistiu')),
  tentativas int not null default 0,
  proxima_tentativa_em timestamptz,
  ultimo_status_http int,
  ultimo_erro text,
  payload jsonb,
  criado_em timestamptz not null default now(),
  entregue_em timestamptz
);
create index envios_fila on envios (status, proxima_tentativa_em);
create index envios_dono on envios (owner_id, criado_em desc);

create table envio_tentativas (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users on delete cascade,
  envio_id uuid not null references envios on delete cascade,
  numero int not null,
  iniciado_em timestamptz not null default now(),
  payload jsonb,
  duracao_ms int,
  status_http int,
  resposta_trecho text,
  erro_codigo text
);
create index tentativas_envio on envio_tentativas (envio_id, numero);

create table api_chaves (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  prefixo text not null,
  hash text not null unique,
  criado_em timestamptz not null default now(),
  ultimo_uso_em timestamptz,
  revogada_em timestamptz
);

create table crm_teste_config (
  owner_id uuid primary key references auth.users on delete cascade,
  modo text not null default 'aceitar'
    check (modo in ('aceitar', 'erro_500', 'recusar_422', 'lento', 'instavel', 'assinatura_401'))
);

create table crm_teste_recebidos (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users on delete cascade,
  idempotency_key text,
  evento text,
  payload jsonb,
  assinatura_ok boolean not null default false,
  repetido boolean not null default false,
  status_respondido int,
  recebido_em timestamptz not null default now()
);
create index crm_recebidos_chave on crm_teste_recebidos (owner_id, idempotency_key);

-- Tabelas só do servidor (sem dono).
create table cache_geocode (
  cidade text primary key,
  bbox double precision[] not null,
  criado_em timestamptz not null default now()
);

create table cache_busca (
  chave text primary key,
  empresas jsonb not null,
  criado_em timestamptz not null default now()
);

create table limites_uso (
  owner_id uuid not null references auth.users on delete cascade,
  tipo text not null check (tipo in ('busca', 'analise', 'envio')),
  janela timestamptz not null,
  quantidade int not null default 0,
  primary key (owner_id, tipo, janela)
);
