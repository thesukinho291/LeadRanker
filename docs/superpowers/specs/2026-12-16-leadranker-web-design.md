# LeadRanker Web: design

Data: 2026-12-16. Status: rascunho para aprovação.

## 1. Para que serve e por quê

O LeadRanker hoje é um app desktop em Python (CustomTkinter). Ele busca empresas no OpenStreetMap por cidade e nicho, analisa o site, dá uma nota de prioridade e monta a mensagem de WhatsApp. A versão web faz a mesma coisa e acrescenta o que falta para os leads **chegarem num CRM**: uma API REST própria, um webhook de saída assinado, um registro de cada envio e uma tela de integração para descobrir por que algo não chegou.

Por que agora: o Mario quer uma vaga na SprintHub, que vende uma plataforma de CRM, marketing, vendas e atendimento com agentes de IA no WhatsApp. **A vaga mirada é de suporte.** O projeto precisa mostrar que ele entende como um lead entra num CRM e o que fazer quando a integração falha. Ele também quer **aprender REST e webhook** construindo isso de verdade.

É uma ferramenta de verdade: o Mario vai usar na PachBann, a empresa dele, com login. Quem avalia entra por um modo de demonstração.

Como saber que deu certo: um recrutador abre o link, clica em "ver demonstração", envia leads para o CRM de teste, força um erro, lê o motivo em português e reenvia, tudo em poucos minutos e sem explicação. E o Mario consegue chamar a API pelo Postman e explicar cada código de resposta.

## 2. Objetivos, o que fica fora e o que seria um fracasso

**Objetivos (versão enxuta):**
- Busca por cidade e nicho (OpenStreetMap).
- Lista de leads com nota, classificação, motivos e confiança dos dados.
- Funil por lead: novo, contatado, respondeu, fechou, perdido, com data do último contato.
- Análise do site com IA (resumo, se parece ativa, explicação da nota, mensagem).
- Envio para o CRM por webhook assinado, com reenvio que não duplica e um registro de cada tentativa.
- Tela de integração com os envios, os erros e o motivo, e o botão de reenviar.
- CRM de teste que recebe os webhooks e pode falhar de propósito.
- API REST com chave própria, para usar de fora (Postman ou curl).
- Modo de demonstração separado dos dados reais.

**Fora desta versão:** login de equipe, relatórios, exportação para Excel (o Python já faz), envio automático de WhatsApp, integração pronta com um CRM específico (o envio é por webhook genérico; qualquer CRM que aceite webhook recebe) e Google Places.

**Fracasso, mesmo funcionando:**
- Parecer um produto concorrente ou uma startup: landing page, planos, preços, logo de produto, frases de marketing. É uma ferramenta interna que **alimenta** um CRM.
- A IA inventar dado (telefone, empresa, endereço). A IA nunca busca leads e nunca cria um dado de contato que não esteja na fonte.
- A demonstração gastar a cota do Gemini ou deixar um visitante ver os leads reais.
- A chave do Gemini ir para o GitHub ou para o navegador.
- Textos (README, telas) com cara de marketing. Têm que soar como o Mario: simples, primeira pessoa no README.

## 3. Restrições

- **Custo zero.** Vercel no plano grátis (Hobby) e Supabase no plano grátis. Nenhum serviço que peça cartão.
- **Stack que o Mario domina:** React, TypeScript, Vite, Tailwind, Supabase e Vercel.
- **Gemini** pela API grátis do Google AI Studio. A chave fica em `GEMINI_API_KEY`: no `.env` local (já criado e ignorado pelo git) e nas variáveis de ambiente da Vercel. Só roda no servidor. Só recebe dados públicos de empresas, porque no plano grátis o Google pode usar o conteúdo. O plano grátis tem limite de pedidos por minuto e por dia.
- **OpenStreetMap:** o Nominatim aceita no máximo 1 pedido por segundo e exige um User-Agent que identifique o app (sem e-mail pessoal: nome do app e link do repositório). O Overpass pode recusar pedidos vindos de servidores compartilhados, então tudo passa por cache.
- **Vercel Hobby:** é para uso não comercial. Aceito pelo Mario por enquanto, já que o uso na PachBann é pequeno e interno. O agendador (cron) da Vercel no Hobby roda no máximo uma vez por dia.
- **Supabase grátis:** o projeto pausa depois de uma semana sem uso. O cron diário da Vercel (limpeza da demonstração) faz uma consulta ao banco e mantém o projeto ativo.
- **Commits e nomes de branch** não mencionam IA nem levam a linha `Co-Authored-By`.

## 4. Formas de construir que foram consideradas

| | Como é | Ganha | Perde |
|---|---|---|---|
| **A (escolhida)** | Front em React/Vite e API como funções na Vercel, no mesmo repositório. Banco e login no Supabase. | Um repositório, um deploy, TypeScript em Node, que o Mario já usa, e os logs da API num lugar só, o que é bom para treinar suporte. | O cron da Vercel no plano grátis só roda uma vez por dia, então o reenvio automático usa o agendador do Supabase. |
| B | Front na Vercel e API nas Edge Functions do Supabase. | O agendador fica junto da API. | Deno em vez de Node, dois lugares para publicar e dois lugares para ver logs. |
| C | Next.js na Vercel. | Telas e API num framework só. | Mais um framework para aprender, e o foco é API e webhook. |

O Mario deixou a decisão técnica comigo, e a escolha foi **A**.

**Detalhe de A (decisão minha):** a API inteira roda como **uma função só** na Vercel, um app [Hono](https://hono.dev) em `api/[[...rota]].ts`, com as rotas separadas por assunto em `server/rotas/leads.ts`, `server/rotas/envios.ts` e assim por diante. Motivos: o plano grátis da Vercel limita o número de funções por deploy (é preciso conferir o número atual), e no Hono cada rota fica escrita de forma explícita (`app.get('/api/leads', ...)`), o que facilita ler e aprender REST. A validação usa zod.

## 5. Como o usuário usa

### 5.1 Entrar
- **Mario:** e-mail e senha (Supabase Auth). Só uma conta real, e o cadastro público fica desligado.
- **Visitante:** botão "Ver demonstração" na tela de entrada. Cria um **usuário anônimo** do Supabase, um espaço só daquele visitante, já com dados de exemplo: uns 15 leads com análise pronta, alguns envios com sucesso e com erro, e o CRM de teste ligado. Assim um visitante não vê nem mexe nos dados de outro. Uma faixa no topo avisa: "Você está na demonstração. Os dados são de exemplo e somem em 24 h."
- Na demonstração **não** há busca nova no mapa nem chamada ao Gemini. O botão de buscar abre uma busca de exemplo já guardada, e o botão de analisar mostra a análise já pronta. Isso protege as cotas (decisão minha). Todo o resto funciona de verdade: funil, envio, falhas, reenvio, chave de API e chamadas pelo Postman.
- Um cron diário da Vercel apaga os usuários anônimos com mais de 24 h, e os dados deles saem junto em cascata.

### 5.2 Telas
Visual sóbrio de ferramenta interna, sem página de apresentação. Menu lateral com cinco telas:

1. **Buscar:** cidade, nicho e quantidade (até 30). O resultado aparece em "Leads".
2. **Leads:** tabela ordenada pela nota, com as colunas nome, nota e classificação (quente, bom, médio, frio), confiança geral, etapa do funil, último contato e se já foi enviado ao CRM. Tem filtros por classificação, etapa, "tem site", "tem telefone", "enviado/não enviado". Dá para marcar vários leads e clicar em **"Enviar para o CRM"**. Clicar num lead abre o painel do lead:
   - nota dividida nas quatro partes, com os motivos;
   - dados com a confiança de cada campo e o porquê ("telefone do mapa igual ao do site: alta");
   - idade do cadastro no mapa ("editado pela última vez há 4 anos");
   - avisos de possível rede ou filial e de possível duplicado;
   - bloco da IA: resumo do site, "parece ativa?" com o motivo e a explicação da nota em uma frase;
   - mensagem de abordagem editável, botão de copiar e botão de abrir o WhatsApp (o envio continua manual);
   - etapa do funil e data do último contato (ao mudar para "contatado", a data é preenchida com hoje e pode ser editada);
   - histórico de envios desse lead ao CRM.
3. **Integração (a tela principal para a vaga de suporte):**
   - Configuração: URL do webhook, segredo (mostrar, copiar, gerar outro) e o botão **"Testar conexão"**, que manda um evento `ping`.
   - Lista de envios, com os filtros todos, enviado, com erro, aguardando nova tentativa e desistiu. Cada linha mostra o lead, o horário, o número de tentativas, a resposta do CRM e o motivo do erro em português.
   - Detalhe do envio: o JSON mandado, os cabeçalhos (com a assinatura), o que o CRM respondeu (código e trecho do corpo), a linha do tempo das tentativas, o **motivo do erro e o que fazer** (ver 7.4) e o botão **Reenviar**.
4. **CRM de teste:** escolha do comportamento (aceitar, erro 500, recusar dados 422, demorar mais que o limite, instável com 50% de erro, rejeitar assinatura 401). Mostra a lista do que chegou, com horário, se a assinatura conferiu e se foi **repetido e ignorado** (mesma chave de idempotência). Em toda conta nova, a URL do webhook já vem apontando para este CRM de teste.
5. **API:** gerar e revogar chaves (a chave aparece uma vez só) e exemplos prontos de curl para cada rota, já com a URL certa.

## 6. Dados e regras de negócio

### 6.1 Fonte de empresas (trocável)
Interface `FonteDeEmpresas { buscar(cidade, nicho, quantidade): Promise<EmpresaBruta[]> }`. A única implementação agora é `FonteOpenStreetMap`:
- Nominatim → caixa da cidade (`<cidade>, Brasil`). Fica guardada em cache (tabela `cache_geocode`) para sempre, e no máximo 1 pedido por segundo por instância.
- Overpass → mesma lógica de filtros por nicho de `src/places_api.py` (`filtros_osm_por_nicho`), trocando `out tags center` por **`out meta center`** para receber `timestamp` e `version` de cada elemento.
- Cache das buscas (tabela `cache_busca`, chave = cidade e nicho normalizados) por 7 dias, compartilhado entre buscas.

### 6.2 Nota (portada do Python)
Port fiel de `src/lead_scorer.py`: quatro partes (contato 25%, presença digital 35%, oportunidade 30%, qualidade dos dados 10%), menos 35 pontos se for rede, limite de 100, e a classificação quente ≥70, bom ≥50, médio ≥30, frio. Testes automáticos com os mesmos casos nas duas versões garantem a mesma nota.

Correções de nome: `nota_google` sai (sempre valia 0), e `quantidade_avaliacoes` passa a se chamar `campos_preenchidos_osm`, que é o que ele conta.

A IA **não** muda a nota. Ela só explica a nota em uma frase.

### 6.3 Análise de site (no servidor)
Port de `src/site_analyzer.py` (HTTPS, status, tempo, título, formulário, link de WhatsApp e de Instagram, pouco conteúdo) e mais:
- extração dos telefones que aparecem no site (texto e links `tel:` e `wa.me`);
- texto limpo do site (até cerca de 4.000 caracteres) para a IA.

**Segurança (obrigatória):** a URL vem do mapa, então antes de buscar a página o servidor deve:
- aceitar só `http` e `https`;
- resolver o DNS e recusar endereços privados, de loopback e link-local;
- checar cada redirecionamento da mesma forma (no máximo 3);
- esperar no máximo 8 s;
- ler no máximo 1 MB.

A análise roda **um lead por chamada** (`POST /api/leads/:id/analisar`). A tela chama em sequência e mostra o progresso, um "analisando 3 de 20".

### 6.4 IA (Gemini)
Uma chamada por lead, com resposta em JSON com esquema fixo:
`{ resumo, parece_ativa: "sim"|"nao"|"incerto", motivo_ativa, explicacao_nota, mensagem, telefone_normalizado, instagram_normalizado }`.
- Entrada: dados públicos do lead, partes e motivos da nota e o texto do site.
- O prompt manda usar só o que foi dado. No código, um telefone ou Instagram que a IA devolver só é aceito se os dígitos ou o usuário **aparecerem no material de entrada**. Se não aparecerem, a sugestão é descartada.
- O modelo é configurável por variável de ambiente (padrão: o modelo Flash grátis atual).
- Se o Gemini falhar ou passar do limite, a análise do site e a nota continuam valendo. A mensagem cai para o modelo fixo portado de `src/message_builder.py`, e a tela avisa: "Não consegui usar a IA agora (limite do plano grátis). Usei a mensagem padrão."
- **Jeito de escrever:** o arquivo `prompts/voz.md` vai como instrução de sistema em toda chamada. Ele é genérico, para qualquer pessoa e qualquer tipo de negócio. A mensagem sai curta, com um detalhe verdadeiro do negócio ligado ao que o remetente oferece, sem palavras de marketing e sem inventar nada. O servidor lê o arquivo na hora do deploy (importado como texto) e troca os campos `{remetente_*}` pelo **perfil de quem envia** da conta. Para mudar o tom, basta editar esse `.md`.
- **Perfil de quem envia** (tabela `perfis`: owner_id, nome, empresa, oferta, cidade, exemplos_texto): preenchido numa área "Meu perfil" e obrigatório antes da primeira análise com IA. A conta do Mario usa os dados dele e da PachBann. A demonstração vem com um perfil fictício, que o visitante pode editar para ver a mensagem mudar.
- Observação: a **nota** continua pensada para quem vende presença digital (sem site = nota alta), como no Python. Deixar os pesos da nota configuráveis por tipo de oferta fica para depois.

### 6.5 Qualidade dos dados
- **Idade do cadastro:** vem do `timestamp` do OSM. Acima de 3 anos baixa a confiança dos campos vindos do mapa.
- **Telefone mapa × site:** os dois são normalizados para o formato `+55DDNNNNNNNN`. Se forem iguais, a confiança é alta. Se forem diferentes, aparece o aviso "telefone diferente no site" com os dois números, e a confiança fica média. Se só um existe, é média se veio do site e baixa se veio só do mapa com cadastro antigo. Se o site tem link de WhatsApp, esse número vira o WhatsApp do lead.
- **Confiança por campo** (telefone, WhatsApp, site, endereço, Instagram): alta, média ou baixa, com a frase do motivo. A confiança geral do lead é a menor entre telefone e site.
- **Duplicados** (dentro da conta): mesmo telefone normalizado, mesmo domínio de site, ou mesmo nome normalizado a menos de 100 m. O segundo fica marcado com `duplicado_de` e aparece com aviso. Não é apagado.
- **Rede ou filial:** regras do Python (lista de marcas, `brand:wikidata`, `branch`) e mais uma: o mesmo nome aparece 3 vezes ou mais na mesma busca.
- **Busca repetida:** o mesmo elemento do mapa (`osm_type` + `osm_id`) atualiza o lead que já existe, sem criar outro e sem mexer na etapa do funil.

### 6.6 Funil
Etapas `novo → contatado → respondeu → fechou | perdido`. Qualquer etapa pode ir para qualquer outra (o funil é simples). `ultimo_contato_em` é preenchido ao entrar em "contatado" ou "respondeu" e pode ser editado.

## 7. Integração: API REST e webhook

### 7.1 Autenticação da API
- As telas usam o token de sessão do Supabase (`Authorization: Bearer <jwt>`).
- Uso de fora: chave da API `lr_<aleatório>` em `Authorization: Bearer lr_...`. Só o hash fica guardado, e a lista mostra só o prefixo.
- Erros sempre no formato `{ "erro": { "codigo": "lead_nao_encontrado", "mensagem": "texto em português", "campos": {...}? } }`.

### 7.2 Rotas

| Método e rota | O que faz | Respostas |
|---|---|---|
| `POST /api/buscas` `{cidade, nicho, quantidade}` | busca no mapa, dá a nota e salva | 201 com os leads, 400 com dado inválido, 502 se o mapa falhou, 429 se passou do limite |
| `GET /api/leads` `?etapa=&classificacao=&nota_min=&enviado=&pagina=` | lista | 200 |
| `GET /api/leads/:id` | detalhe | 200, 404 |
| `PATCH /api/leads/:id` `{etapa?, ultimo_contato_em?, mensagem?, nome?, telefone?, whatsapp?, site?, instagram?, endereco?}` | atualiza; dado de contato editado passa a ter origem "editado por você" e confiança alta | 200, 400, 404 |
| `POST /api/leads/:id/analisar` | analisa o site e roda a IA | 200, 404, 429 (limite do Gemini; a análise sem IA continua salva) |
| `POST /api/leads/enviar` `{lead_ids: [...], forcar?: bool}` | cria os envios e já tenta a primeira entrega | **202** `{criados: [...], ignorados: [{lead_id, motivo: "ja_enviado", envio_id}]}`; **409** se todos já tinham sido enviados; 400; 422 se não há URL de webhook configurada |
| `GET /api/envios` `?status=&lead_id=` | lista | 200 |
| `GET /api/envios/:id` | detalhe com as tentativas | 200, 404 |
| `POST /api/envios/:id/reenviar` | nova tentativa na hora, com a mesma chave de idempotência | 202; 409 se já foi entregue |
| `GET/PUT /api/integracao` | URL e segredo (`PUT {url}`; `POST /api/integracao/segredo` gera outro) | 200, 400 |
| `POST /api/integracao/testar` | manda um `ping` | 200 com o resultado |
| `POST/GET/DELETE /api/chaves` | chaves da API | 201, 200, 204 |
| `POST /api/crm-teste/:conta/webhook` | **o CRM de teste recebendo** (público, valida a assinatura) | conforme o comportamento escolhido |
| `GET/PUT /api/crm-teste/modo`, `GET /api/crm-teste/recebidos` | controle e histórico do CRM de teste | 200 |
| `POST /api/interno/processar-envios` | chamado pelo agendador do Supabase a cada minuto | 200; 401 sem o segredo interno |
| `GET /api/interno/limpar-demo` | cron diário da Vercel | 200; 401 sem `CRON_SECRET` |

Limite de uso: cada conta pode fazer no máximo 10 buscas por hora e 60 análises por hora (decisão minha), e a resposta acima disso é 429.

### 7.3 Webhook de saída
- `POST` para a URL configurada, `Content-Type: application/json`, esperando no máximo 10 s.
- Cabeçalhos:
  - `X-LeadRanker-Evento: lead.enviado` (ou `ping`);
  - `X-LeadRanker-Timestamp: <unix>`;
  - `X-LeadRanker-Assinatura: sha256=<HMAC-SHA256(segredo, timestamp + "." + corpo)>`;
  - `Idempotency-Key: <id do envio>`.
- Corpo: `{ evento, enviado_em, lead: { id, nome, telefone, whatsapp, site, instagram, endereco, cidade, nicho, nota, classificacao, motivos, confianca, etapa, mensagem, origem: "openstreetmap", osm_url } }`.
- **Idempotência:** cada envio tem um id fixo que vai em toda tentativa. Quem recebe usa esse id para ignorar repetidos, e o CRM de teste faz exatamente isso para mostrar o conceito. Do lado do LeadRanker, um lead só ganha um envio novo com `forcar: true`.
- **O que cada tentativa manda (decisão minha):** enquanto o envio não foi aceito, cada tentativa, automática ou pelo botão Reenviar, **monta o corpo de novo a partir do lead atual**. Assim, corrigir o telefone e reenviar resolve um 422. A chave de idempotência continua a mesma. O `payload` guardado em `envios` passa a ser o da última tentativa, e cada tentativa guarda o próprio corpo em `envio_tentativas.payload`.
- **Quando o CRM de teste considera repetido:** só depois de **aceitar** (responder 2xx) aquela chave uma vez. Uma tentativa que antes recebeu 422 ou 500 não conta como recebida. Isso é o comportamento certo de idempotência.
- **Para onde a conta pode mandar (decisão minha):**
  - Conta de demonstração (anônima): só para o próprio CRM de teste. A URL aparece travada na tela, com a explicação.
  - Conta real: qualquer URL `https`, passando pela mesma proteção contra endereços internos da análise de site. Essa proteção vira um módulo compartilhado, `server/rede/`. O limite é de 60 envios por hora por conta.
  - Chave de API e "Testar conexão" funcionam nas duas.
- **Novas tentativas automáticas** só para erros que podem passar sozinhos: demora, erro de rede, 429 e 5xx. Esperas de 1, 5, 15 e 60 minutos. Depois de 5 tentativas o envio vira "desistiu". Erros 4xx (menos 408 e 429) **não** são tentados de novo sozinhos, porque reenviar o mesmo dado não resolve. Esses ficam esperando a correção e o reenvio manual.
- O agendador do Supabase (pg_cron com pg_net) chama `/api/interno/processar-envios` a cada minuto. A rota pega os envios vencidos (com trava para dois processos não pegarem o mesmo) e tenta de novo.
- Cada tentativa vira uma linha em `envio_tentativas`: horário, código HTTP, duração, até 2 KB da resposta e o erro.

### 7.4 Erros em português (tela de integração)

| Situação | Motivo mostrado | O que fazer |
|---|---|---|
| demorou mais de 10 s | O CRM não respondeu em 10 segundos. | Vamos tentar de novo às HH:MM. Se repetir, veja se o CRM está fora do ar. |
| DNS ou conexão recusada | Não consegui chegar no endereço do webhook. | Confira a URL na configuração. |
| 401/403 | O CRM recusou a assinatura. | Confira se o segredo é o mesmo nos dois lados. |
| 404 | Esse endereço de webhook não existe no CRM. | Confira a URL. |
| 422/400 | O CRM recusou os dados: \<trecho da resposta\>. | Corrija o lead e reenvie. Reenviar sem corrigir vai dar o mesmo erro. |
| 429 | O CRM pediu para ir mais devagar. | Nova tentativa automática às HH:MM. |
| 5xx | Erro do lado do CRM (código N). | Nova tentativa automática às HH:MM. |

## 8. Banco (Supabase/Postgres)
Toda tabela da conta tem `owner_id` (o usuário do Supabase Auth, real ou anônimo) e **RLS ligado** com a regra `owner_id = auth.uid()`. Assim, o navegador nunca vê dado de outra conta.

Na API, a autenticação descobre o `owner_id` de quem chamou, pelo token de sessão ou pela chave `lr_`. Uma chave `lr_` não tem token do Supabase, então o RLS não teria como reconhecer quem chamou.

Decisão minha: toda rota acessa o banco por **um único módulo**, `server/db/daConta(ownerId)`. Ele usa a chave de serviço e **sempre** coloca `owner_id = <dono>` em toda leitura e escrita. Nenhuma rota usa o cliente do Supabase direto. Testes automáticos garantem que uma conta não lê nem altera dado de outra. Na aula 3 isso vira assunto: por que a chave de serviço é perigosa e como esse módulo limita o estrago.

- `leads`:
  - origem: id, owner_id, osm_type, osm_id, nome, telefone, whatsapp, site, instagram, endereco, cidade, nicho, lat, lon, osm_editado_em, osm_versao, campos_preenchidos_osm, rede, motivo_rede, duplicado_de;
  - nota: nota, nota_partes jsonb, classificacao, motivos text[], confianca jsonb;
  - análise: site_analise jsonb, ia jsonb (resumo, parece_ativa, ...), mensagem;
  - funil e datas: etapa, ultimo_contato_em, criado_em, atualizado_em;
  - restrição única (owner_id, osm_type, osm_id).
- `envios`: id (é a chave de idempotência), owner_id, lead_id, status (`pendente|enviado|erro_aguardando|erro_definitivo|desistiu`), tentativas, proxima_tentativa_em, ultimo_status_http, ultimo_erro, payload jsonb, criado_em, entregue_em.
- `envio_tentativas`: envio_id, numero, iniciado_em, payload jsonb, duracao_ms, status_http, resposta_trecho, erro_codigo.
- `integracoes`: owner_id (pk), webhook_url, segredo, atualizado_em.
- `api_chaves`: id, owner_id, prefixo, hash, criado_em, ultimo_uso_em, revogada_em.
- `crm_teste_config`: owner_id, modo. `crm_teste_recebidos`: owner_id, idempotency_key, evento, payload, assinatura_ok, repetido, status_respondido, recebido_em.
- `cache_geocode`, `cache_busca`: compartilhadas, sem owner, acessadas só pelo servidor.
- `limites_uso`: contagem por conta e por janela de tempo, para o 429.

## 9. Estrutura do repositório
Mesmo repositório `thesukinho291/LeadRanker`. Decisão minha:
- o estado atual ganha a tag `v1-desktop`;
- o app Python sai da branch `main`;
- o README aponta para a tag de quem quiser a versão desktop.

```
api/[[...rota]].ts      entrada única da API (Hono)
server/rotas/           leads, buscas, envios, integracao, chaves, crm-teste, interno
server/fontes/          FonteDeEmpresas + FonteOpenStreetMap
server/nota/            port da nota e da mensagem padrão
server/db/              daConta(ownerId): único acesso ao banco
server/rede/            proteção contra endereços internos (site e webhook)
server/site/            análise de site
server/ia/              Gemini
server/webhook/         assinatura, entrega, novas tentativas, erros em português
src/                    React (telas)
supabase/migrations/    tabelas, RLS, pg_cron
tests/                  Vitest
```

Testes automáticos (Vitest) para:
- nota (mesmos casos do Python);
- normalização de telefone;
- assinatura HMAC;
- regra de tentar de novo ou não por código HTTP;
- idempotência do CRM de teste;
- bloqueio de endereços internos.

## 10. README
Em primeira pessoa e tom simples. Conta:
- o problema da PachBann (achar empresas que valem o contato e não perder o histórico);
- por que OpenStreetMap;
- o que a IA faz e o que ela **não** faz;
- como um lead chega no CRM, com o desenho do caminho;
- a seção **"Quando o envio dá erro"**, a tabela 7.4 explicada como para um cliente;
- como rodar localmente;
- exemplos de curl.

Sem logo, sem slogan, sem planos.

## 11. Publicação
Projeto novo na Vercel ligado ao repositório, com endereço `*.vercel.app` (subdomínio próprio fica para depois). Projeto novo no Supabase grátis. Variáveis de ambiente:
- `GEMINI_API_KEY`;
- `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`;
- `CRON_SECRET`;
- `INTERNO_SECRET`, que é o que o pg_cron manda;
- `GEMINI_MODELO`.

Login anônimo ligado no Supabase, cadastro público por e-mail desligado e a conta do Mario criada à mão.

## 12. Fica para quem construir
- Biblioteca de componentes e o visual exato (Tailwind, sóbrio, legível).
- Paginação, debounce e detalhes de cache.
- Os dados de exemplo da demonstração (empresas fictícias com nomes claramente inventados, nunca empresas reais com dados alterados).
- Como guardar o segredo do webhook (texto simples no banco com RLS é aceitável nesta versão).

## 13. Como vamos construir: em aulas práticas

O Mario quer aprender API, REST e webhook fazendo, e não só lendo. Por isso a construção se divide em duas partes.

**O que eu (Claude) construo sozinho:** a base do projeto, as telas em React, a busca no mapa, o port da nota, a análise de site e a integração com o Gemini. Isso não é o foco do aprendizado, e o Mario revisa depois.

**O que o Mario constrói, guiado passo a passo:** tudo que é API e webhook. Cada aula segue o mesmo formato:
1. **O que vamos fazer e por quê**, em duas ou três frases, ligado a um caso real ("é isso que o CRM da SprintHub faz quando recebe um lead").
2. **Onde mexer:** o arquivo exato e o trecho de código para colar, com cada linha importante explicada.
3. **Testar:** o comando curl, ou a chamada no cliente HTTP, e o que deve aparecer.
4. **Quebrar de propósito:** um jeito de causar o erro (chave errada, campo faltando, segredo trocado), ler o que aparece no log e explicar o motivo, como num atendimento de suporte.
5. **Conferir:** duas ou três perguntas rápidas para ver se ficou claro antes da próxima aula.

Cada aula também fica salva em `docs/aulas/NN-nome.md`, para o Mario consultar depois e para o projeto mostrar como foi feito.

Sequência das aulas:

| # | Aula | Conceito |
|---|---|---|
| 0 | Preparar o computador (Node, editor, cliente HTTP) e rodar o projeto | ambiente |
| 1 | Primeira rota: `GET /api/saude` | pedido e resposta, método, status 200, JSON |
| 2 | `GET /api/leads` lendo do banco, com filtros | parâmetros na URL, 401 sem login |
| 3 | Chave de API | cabeçalho `Authorization`, por que só o hash fica guardado |
| 4 | `PATCH /api/leads/:id` com validação | 400, 404, formato de erro |
| 5 | `POST /api/leads/enviar` | 202, 409, criar um recurso |
| 6 | O CRM de teste recebendo | o lado de quem recebe o webhook |
| 7 | Assinatura HMAC | assinar, conferir e o 401 com o segredo errado |
| 8 | Idempotência | mesma entrega duas vezes sem duplicar |
| 9 | Erros e novas tentativas | modos do CRM de teste e a tela de integração |
| 10 | Agendador do Supabase chamando a API | pg_cron, rota interna protegida |
| 11 | Publicar e investigar em produção | variáveis de ambiente, logs da Vercel |

O plano de implementação segue essa divisão: as tarefas de API e webhook viram aulas, e as outras são construídas direto.

## 14. Depois desta versão
- Atualizar o card do LeadRanker no portfólio (`thesukinho291/portfolio`).
- Login de equipe e relatórios.
- Subdomínio em pachbann.com.br.
