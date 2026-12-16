# LeadRanker Web: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Tarefas marcadas como AULA não são implementadas por agente.** Nelas, o Claude escreve antes os testes que estão falhando e o arquivo `docs/aulas/NN-*.md`, e depois guia o Mario no chat, passo a passo: o que fazer, onde colar, por que, como testar e como quebrar de propósito. Quem escreve o código da aula é o Mario. O Claude só revisa e explica.

**Goal:** versão web do LeadRanker que busca e qualifica leads no OpenStreetMap e os envia para um CRM por API REST e webhook assinado, com tela de integração, CRM de teste e modo de demonstração.

**Architecture:** SPA em React/Vite servida pela Vercel. A API inteira é um app Hono numa única função da Vercel (`api/[[...rota]].ts`, runtime Node.js), com as rotas separadas por assunto em `server/rotas/`. Banco, login (e-mail e anônimo) e agendador (pg_cron + pg_net) ficam no Supabase. Toda rota acessa o banco por `daConta(ownerId)`.

**Tech Stack:** Node LTS (local: a instalada pelo winget; na Vercel: a versão mais nova que ela oferecer, fixada em `engines`), TypeScript, Vite, React, React Router, Tailwind, Hono, zod, @supabase/supabase-js, Vitest, Gemini REST API (`generativelanguage.googleapis.com`).

**Spec:** `docs/superpowers/specs/2026-12-16-leadranker-web-design.md` (ler junto; as seções são citadas como §N).

## Global Constraints

- Custo zero: Vercel Hobby e Supabase grátis. Nada que peça cartão.
- `GEMINI_API_KEY` só no servidor. Nunca com prefixo `VITE_`, nunca no bundle, nunca commitada (o `.env` já está no `.gitignore`).
- Só dados públicos de empresas vão para o Gemini.
- Nominatim: no máximo 1 pedido/s. User-Agent `LeadRanker/2.0 (+https://github.com/thesukinho291/LeadRanker)`, sem e-mail.
- A IA nunca cria lead nem dado de contato (§6.4).
- Commits e branches não mencionam IA e não levam `Co-Authored-By`. Autor: o já configurado no repositório.
- Texto de tela e README: português simples, sem marketing. README em primeira pessoa. Nada de landing page, planos ou logo de produto.
- A coleção do Postman exportada para o repositório nunca leva token nem chave `lr_`: esses ficam num ambiente do Postman ("LeadRanker local"), que não é exportado.
- Erros da API sempre em `{ "erro": { "codigo", "mensagem", "campos"? } }`, com a mensagem em português.
- Nomes vindos do spec, usados exatamente assim: etapas `novo|contatado|respondeu|fechou|perdido`; classificações `quente|bom|medio|frio`; status de envio `pendente|enviado|erro_aguardando|erro_definitivo|desistiu`; modos do CRM de teste `aceitar|erro_500|recusar_422|lento|instavel|assinatura_401`.

## Review Focus

1. **Cidade que o Nominatim não acha** (erro de digitação, "Sorocaba SP" sem vírgula): responde 404 `cidade_nao_encontrada` com "Não achei a cidade 'X' no mapa. Confira o nome." e não um 502 genérico. Teste na Tarefa 8.
2. **Overpass ocupado** (429/504 ou demora): se houver cache, mesmo vencido, devolve o cache com `aviso: "resultado guardado de DD/MM"`. Sem cache, responde 502 `mapa_indisponivel` com "O mapa está ocupado agora. Tente de novo em 1 minuto." Teste na Tarefa 8.
3. **Telefone bagunçado no mapa** (`"(15) 3232-1010; (15) 99876-5432"`, `"+55 15 3232 1010"`, `"3232-1010"` sem DDD): usa o primeiro número válido. Sem DDD, devolve `null` (não inventa DDD). Teste na Tarefa 5.
4. **Site que não é HTML** (PDF, imagem, 5 MB, charset latin1, redirecionamento para `http://192.168.0.1`): a análise não quebra, para no limite e marca o motivo. Teste na Tarefa 6.
5. **Dois processamentos de envio ao mesmo tempo** (cron e botão Reenviar juntos): o mesmo envio não é entregue duas vezes na mesma janela. Verificação na Aula 10, chamando a função SQL `pegar_envios_vencidos` em duas sessões.

---

## Ordem

Aula 0 → T1 → T2 → T3 → T4 → T5 → T6 → T7 → Aula 1 → Aula 2 → T8 → T9 → T10 → Aula 3 → Aula 4 → Aula 5 → Aula 6 → Aula 7 → Aula 8 → Aula 9 → Aula 10 → T11 → T12 → Aula 11.

---

### Aula 0: Preparar o computador — AULA

**Files:** Create: `docs/aulas/00-preparar.md`

- [ ] **Step 1:** O Claude instala pelo `winget` (a pedido do Mario): `OpenJS.NodeJS.LTS`, `Google.AntigravityIDE` (o editor escolhido pelo Mario) e `Postman.Postman` (cliente HTTP; é o que a SprintHub usa). O Mario cria a conta grátis do Postman ele mesmo. Depois escreve `docs/aulas/00-preparar.md` explicando o que é cada um e por que precisa.
- [ ] **Step 2:** Verificação, num terminal novo: `node -v` mostra a LTS instalada e `npm -v` mostra um número. O Antigravity abre a pasta do LeadRanker, e o Postman abre com a conta do Mario. Criar a coleção "LeadRanker" com a variável `base_url`, que começa como `http://localhost:5173` e passa para a URL da Vercel na Aula 11. A coleção é exportada para `postman/LeadRanker.postman_collection.json` ao fim de cada aula.
- [ ] **Step 3:** O Mario cria a conta grátis no Supabase (se ainda não tiver) e confirma que já tem login na Vercel com o GitHub.

---

### Tarefa 1: Base do projeto

**Files:**
- Remove: `main.py`, `src/*.py`, `requirements.txt`, `imagens/` (antes, criar a tag)
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `tailwind` (config do Tailwind v4 via plugin do Vite), `index.html`, `src/main.tsx`, `src/App.tsx`, `api/[[...rota]].ts`, `server/app.ts`, `server/tipos.ts`, `server/http/erro.ts`, `vercel.json`, `.env.example`, `tests/app.test.ts`
- Modify: `.gitignore` (adicionar `node_modules/`, `dist/`, `.vercel/`)

**Interfaces:**
- Produces:
  - `server/tipos.ts`: `type Ambiente = { Variables: { ownerId: string; anonimo: boolean } }`
  - `server/app.ts`: `export const app: Hono<Ambiente>` com `basePath('/api')`, `notFound` → `responderErro(c, 404, 'rota_nao_encontrada', 'Essa rota não existe.')`, `onError` → 500 `erro_interno` ("Algo deu errado do nosso lado. Tente de novo.") com `console.error` do erro
  - `server/http/erro.ts`: `responderErro(c: Context, status: 400|401|403|404|409|422|429|500|502, codigo: string, mensagem: string, campos?: Record<string, string>): Response`
  - `api/[[...rota]].ts`: `export default handle(app)` (adaptador `hono/vercel`), runtime Node.js (precisa de `node:dns` e `node:crypto`)
  - `npm run dev`: Vite e a API juntos. Decisão: `vercel dev`, se funcionar sem login extra; se não, plugin `@hono/vite-dev-server` apontando para `server/app.ts`.

- [ ] **Step 1:** Criar a tag `git tag v1-desktop` no commit atual e depois remover os arquivos Python listados.
- [ ] **Step 2:** Criar o projeto Vite (React + TS), instalar hono, zod, @supabase/supabase-js, react-router, tailwind e vitest, e criar `.env.example` com as variáveis da §11, sem valores.
- [ ] **Step 3: Teste que falha**, em `tests/app.test.ts`:
```ts
it('rota inexistente responde 404 no formato de erro', async () => {
  const r = await app.request('/api/nao-existe')
  expect(r.status).toBe(404)
  expect(await r.json()).toEqual({ erro: { codigo: 'rota_nao_encontrada', mensagem: 'Essa rota não existe.' } })
})
```
- [ ] **Step 4:** Implementar `server/app.ts`, `server/http/erro.ts` e `api/[[...rota]].ts`. Rodar `npx vitest run`: PASS.
- [ ] **Step 5:** `npm run dev`. Abrir `http://localhost:5173` mostra a página vazia, e `http://localhost:5173/api/x` mostra o JSON de 404.
- [ ] **Step 6:** Commit: "Começa a versão web (a versão desktop fica na tag v1-desktop)".

---

### Tarefa 2: Banco, login e acesso por conta

**Files:**
- Create: `supabase/migrations/0001_tabelas.sql`, `supabase/migrations/0002_rls.sql`, `server/db/servico.ts`, `server/db/daConta.ts`, `server/auth/autenticar.ts`, `tests/db/daConta.test.ts`, `tests/auth/autenticar.test.ts`

**Interfaces:**
- Produces:
  - Tabelas da §8, mais `perfis` (§6.4). `envios.id` é `uuid default gen_random_uuid()`. FKs com `on delete cascade` até `auth.users`. Índices: `leads(owner_id, nota desc)`, `envios(status, proxima_tentativa_em)`.
  - RLS ligado em toda tabela com `owner_id`, com a policy `owner_id = auth.uid()` para select/insert/update/delete. `cache_geocode`, `cache_busca` e `limites_uso` têm RLS ligado e nenhuma policy (só o servidor acessa).
  - `server/db/servico.ts`: `clienteServico(): SupabaseClient`, com a chave de serviço e `persistSession: false`.
  - `server/db/daConta.ts`: `daConta(ownerId: string)` devolve `{ select(tabela, colunas?), insert(tabela, linhas), update(tabela, valores), delete(tabela), upsert(tabela, linhas, onConflict) }`. Cada função devolve o query builder do supabase-js já com `.eq('owner_id', ownerId)`, ou com `owner_id` preenchido em cada linha no insert e no upsert. `tabela` é do tipo `TabelaDaConta` (união das tabelas que têm `owner_id`). É o **único** jeito que as rotas usam para acessar o banco.
  - `server/auth/autenticar.ts`: middleware `autenticar`. Lê `Authorization: Bearer <token>`. Se o token começa com `lr_`, chama `validarChave(token)` (stub que devolve `null` até a Aula 3). Senão, faz `clienteServico().auth.getUser(token)`. Coloca `ownerId` e `anonimo` (`user.is_anonymous`) no contexto. Sem token ou token inválido: 401 `nao_autenticado`, "Faça login ou mande uma chave de API válida."

- [ ] **Step 1:** Escrever as migrations.
- [ ] **Step 2:** Criar o projeto Supabase pelo conector (região São Paulo, plano grátis, mostrando o custo antes e pedindo o ok do Mario). Aplicar as migrations, ligar o login anônimo, desligar o cadastro público e criar a conta do Mario (ele mesmo define a senha no painel). Preencher o `.env` com URL e chaves.
- [ ] **Step 3: Testes que falham**, em `tests/db/daConta.test.ts`, com um cliente falso que grava as chamadas:
  - `select('leads')` aplica `eq('owner_id', 'u1')`
  - `insert('leads', [{nome:'A'}])` envia `[{nome:'A', owner_id:'u1'}]`
  - `insert` com `owner_id: 'u2'` na linha sobrescreve para `'u1'`
  - `update` e `delete` aplicam `eq('owner_id','u1')`
- [ ] **Step 4: Testes que falham**, em `tests/auth/autenticar.test.ts`: sem cabeçalho → 401 `nao_autenticado`; token inválido (getUser com erro) → 401; token válido → `ownerId` e `anonimo` no contexto (rota de teste montada só no teste).
- [ ] **Step 5:** Implementar. `npx vitest run`: PASS.
- [ ] **Step 6:** Verificação no banco: no SQL do Supabase, com dois usuários de teste, `set request.jwt.claims` de um e `select` em `leads` não traz linha do outro.
- [ ] **Step 7:** Commit: "Tabelas, regras de acesso e autenticação da API".

---

### Tarefa 3: Nota e mensagem padrão (port do Python)

**Files:**
- Create: `server/nota/calcularNota.ts`, `server/nota/mensagemPadrao.ts`, `server/nota/arredondar.ts`, `tests/nota/calcularNota.test.ts`, `tests/nota/mensagemPadrao.test.ts`

**Interfaces:**
- Produces:
  - `type DadosParaNota = { telefone: string; endereco: string; site: string; instagram: string; siteBasico: boolean; siteMotivos: string[]; rede: boolean; motivoRede: string; camposPreenchidosOsm: number }`
  - `type ResultadoNota = { nota: number; partes: { contato: number; presenca: number; oportunidade: number; dados: number }; classificacao: 'quente'|'bom'|'medio'|'frio'; motivos: string[] }`
  - `calcularNota(d: DadosParaNota): ResultadoNota`: port literal de `lead_scorer.py` (versão `v1-desktop`), mesmos textos de motivo, `motivos` limitado a 8.
  - `arredondarComoPython(x: number): number`: arredonda metade para o par, como o `round()` do Python.
  - `mensagemPadrao(l: { nicho: string; cidade: string; site: string; instagram: string; siteBasico: boolean; siteMotivos: string[] }): string`: port de `message_builder.py`.

- [ ] **Step 1: Testes que falham:**
```ts
expect(arredondarComoPython(12.5)).toBe(12); expect(arredondarComoPython(13.5)).toBe(14); expect(arredondarComoPython(83.55)).toBe(84)
// A: telefone, endereço, sem site, sem Instagram, não é rede, 4 campos
expect(calcularNota(A)).toMatchObject({ nota: 84, partes: { contato: 90, presenca: 75, oportunidade: 90, dados: 78 }, classificacao: 'quente' })
// B: A com rede = true, motivoRede "nome contém 'subway'"
expect(calcularNota(B)).toMatchObject({ nota: 40, classificacao: 'medio' }); expect(calcularNota(B).motivos.at(-1)).toContain('Possível filial/rede')
// C: sem telefone, endereco 'Endereço não informado', site https, siteBasico false, com Instagram, 2 campos
expect(calcularNota(C)).toMatchObject({ nota: 14, partes: { contato: 10, presenca: 0, oportunidade: 30, dados: 24 }, classificacao: 'frio' })
```
  E em `mensagemPadrao`: sem site e sem Instagram, contém "criar uma presença digital mais forte".
- [ ] **Step 2:** `npx vitest run tests/nota`: FAIL. Implementar. Rodar de novo: PASS.
- [ ] **Step 3:** Commit: "Nota e mensagem padrão em TypeScript".

---

### Tarefa 4: Fonte OpenStreetMap

**Files:**
- Create: `server/fontes/tipos.ts`, `server/fontes/openstreetmap.ts`, `server/fontes/filtros.ts`, `server/fontes/rede.ts`, `server/fontes/cache.ts`, `tests/fontes/*.test.ts`, `tests/fixtures/overpass-sorocaba-padaria.json`, `tests/fixtures/nominatim-sorocaba.json`

**Interfaces:**
- Produces:
  - `interface FonteDeEmpresas { buscar(cidade: string, nicho: string, quantidade: number): Promise<EmpresaBruta[]> }`
  - `type EmpresaBruta = { osmType: 'node'|'way'|'relation'; osmId: number; nome: string; telefoneBruto: string; site: string; instagram: string; endereco: string; lat: number; lon: number; editadoEm: string|null; versao: number|null; camposPreenchidosOsm: number; rede: boolean; motivoRede: string }`
  - `class FonteOpenStreetMap implements FonteDeEmpresas`, que recebe `fetch` e o acesso ao cache no construtor (para os testes)
  - Erros tipados: `CidadeNaoEncontrada`, `MapaIndisponivel`
  - `filtrosPorNicho(nicho: string): string[]`: port de `filtros_osm_por_nicho`
  - `detectarRede(tags, nomesNaBusca: Map<string, number>): { rede: boolean; motivo: string }`: regras do Python, mais "mesmo nome normalizado 3 ou mais vezes na busca"
  - `normalizarTexto(s: string): string`: tira acento, minúsculas, trim

- [ ] **Step 1: Testes que falham**, com `fetch` falso e fixtures:
  - a consulta enviada ao Overpass contém `out meta center` e o filtro `["shop"~"supermarket|convenience|bakery|butcher"]` para "padaria"
  - Nominatim com `[]` → lança `CidadeNaoEncontrada`
  - Overpass 429 → lança `MapaIndisponivel`
  - fixture com 3 "Padaria Real" → as três com `rede: true` e motivo "nome aparece 3 vezes nesta busca"
  - elemento com `timestamp: "2021-03-04T10:00:00Z", version: 7` → `editadoEm` e `versao` preenchidos
  - dois pedidos ao Nominatim seguidos: o segundo só sai 1000 ms depois do primeiro (relógio falso)
  - cache: a segunda busca de "Sorocaba"/"Padaria" com cache de menos de 7 dias não chama o Overpass
- [ ] **Step 2:** Implementar. Os testes passam.
- [ ] **Step 3:** Commit: "Busca de empresas no OpenStreetMap".

---

### Tarefa 5: Qualidade dos dados

**Files:**
- Create: `server/qualidade/telefone.ts`, `server/qualidade/confianca.ts`, `server/qualidade/duplicados.ts`, `tests/qualidade/*.test.ts`

**Interfaces:**
- Produces:
  - `normalizarTelefone(bruto: string): string | null` → `+55DDNNNNNNNN(N)`. Pega o primeiro número válido. Separadores `;`, `/` e `,`. Sem DDD → `null`.
  - `type NivelConfianca = 'alta'|'media'|'baixa'`
  - `type Confianca = Record<'telefone'|'whatsapp'|'site'|'endereco'|'instagram', { nivel: NivelConfianca; motivo: string; origem: 'mapa'|'site'|'editado' } | null>` e `confiancaGeral(c: Confianca): NivelConfianca` (a menor entre telefone e site; os que são `null` não contam; se os dois forem `null`, `baixa`)
  - `avaliarConfianca(e: { telefoneMapa: string|null; telefonesSite: string[]; whatsappSite: string|null; editadoEm: string|null; site: string; endereco: string; instagram: string; editados: string[] }, agora: Date): Confianca`
  - `acharDuplicado(novo: { id?: string; telefone: string|null; site: string; nome: string; lat: number; lon: number }, existentes: Array<mesmo formato com id: string>): string | null`

- [ ] **Step 1: Testes que falham:**
  - `normalizarTelefone('(15) 3232-1010; (15) 99876-5432')` → `'+551532321010'`
  - `normalizarTelefone('+55 15 99876 5432')` → `'+5515998765432'`
  - `normalizarTelefone('3232-1010')` → `null`
  - mapa e site com o mesmo número → telefone `alta`, motivo "Mesmo número no mapa e no site."
  - números diferentes → `media`, motivo contém os dois números
  - só mapa, editado há 4 anos → `baixa`
  - campo em `editados` → `alta`, origem `editado`, motivo "Você corrigiu esse dado."
  - duplicado por telefone igual; por domínio igual (`www.x.com.br` e `https://x.com.br/contato`); por nome igual a 60 m; **não** duplicado com nome igual a 300 m
- [ ] **Step 2:** Implementar. Os testes passam.
- [ ] **Step 3:** Commit: "Confiança dos dados, telefone e duplicados".

---

### Tarefa 6: Proteção de rede e análise de site

**Files:**
- Create: `server/rede/buscarSeguro.ts`, `server/rede/enderecoBloqueado.ts`, `server/site/analisarSite.ts`, `tests/rede/*.test.ts`, `tests/site/analisarSite.test.ts`

**Interfaces:**
- Produces:
  - `enderecoBloqueado(ip: string): boolean`: bloqueia `0.0.0.0/8`, `10/8`, `100.64/10`, `127/8`, `169.254/16`, `172.16/12`, `192.168/16`, `::1`, `fc00::/7`, `fe80::/10` e IPv4 mapeado em IPv6
  - `buscarSeguro(url: string, o: { metodo?: 'GET'|'POST'; corpo?: string; cabecalhos?: Record<string,string>; timeoutMs: number; maxBytes: number; maxRedirects: number; exigirHttps?: boolean }): Promise<{ status: number; cabecalhos: Headers; corpo: string; truncado: boolean; duracaoMs: number; urlFinal: string }>`. Lança `UrlRecusada` (esquema, IP bloqueado) e `TempoEsgotado`. Resolve o DNS com `node:dns/promises` antes de cada salto e segue os redirecionamentos manualmente.
  - `analisarSite(url: string): Promise<AnaliseSite>`, com `AnaliseSite = { siteBasico: boolean; statusCode: number; tempoResposta: number; https: boolean; titulo: string; temFormulario: boolean; temWhatsapp: boolean; temInstagram: boolean; telefonesSite: string[]; whatsappSite: string|null; textoLimpo: string; motivos: string[] }`. Regras e textos de `site_analyzer.py`, com timeout de 8000 ms, 1 MB e 3 redirecionamentos. `textoLimpo` vai até 4000 caracteres. HTML parseado com `node-html-parser`.

- [ ] **Step 1: Testes que falham:**
  - `enderecoBloqueado` é true para `127.0.0.1`, `10.0.0.5`, `192.168.0.1`, `169.254.169.254`, `::1`, `::ffff:127.0.0.1`, e false para `8.8.8.8`
  - `buscarSeguro('file:///etc/passwd')` lança `UrlRecusada`
  - redirecionamento para `http://192.168.0.1` lança `UrlRecusada` (DNS e fetch falsos)
  - resposta de 5 MB: `truncado: true` e corpo com até 1 MB
  - Review Focus 4: `content-type: application/pdf` → `analisarSite` devolve `siteBasico: true` com o motivo "O link do site abre um arquivo, não uma página."; HTML em latin1 → título com acento correto
  - HTML com `href="https://wa.me/5515998765432"` e o texto "(15) 3232-1010" → `whatsappSite: '+5515998765432'`, `telefonesSite` contém `'+551532321010'`
- [ ] **Step 2:** Implementar. Os testes passam.
- [ ] **Step 3:** Commit: "Análise de site com proteção contra endereços internos".

---

### Tarefa 7: Gemini

**Files:**
- Create: `server/ia/gemini.ts`, `server/ia/instrucao.ts`, `server/ia/validar.ts`, `tests/ia/*.test.ts`
- Uses: `prompts/voz.md` (importado com `?raw`, ou lido com `fs` usando um caminho relativo ao arquivo; confirmar que o arquivo entra no bundle da função)

**Interfaces:**
- Produces:
  - `type Perfil = { nome: string; empresa: string; oferta: string; cidade: string; exemplosTexto: string }`
  - `montarInstrucao(p: Perfil): string`: troca `{remetente_*}`, e campo vazio vira "não informado"
  - `type ResultadoIa = { resumo: string; parece_ativa: 'sim'|'nao'|'incerto'; motivo_ativa: string; explicacao_nota: string; mensagem: string; telefone_normalizado: string|null; instagram_normalizado: string|null }`
  - `analisarComIa(entrada: { lead: object; nota: ResultadoNota; textoSite: string }, perfil: Perfil, f?: typeof fetch): Promise<{ ok: true; ia: ResultadoIa } | { ok: false; motivo: 'limite'|'erro' }>`. Usa `generationConfig.responseMimeType: 'application/json'` e `responseSchema`, e o modelo de `GEMINI_MODELO` (padrão `gemini-2.5-flash`; confirmar o nome atual do modelo grátis antes).
  - `descartarInventado(ia: ResultadoIa, materialEntrada: string): ResultadoIa`: zera `telefone_normalizado` se os dígitos não aparecerem no material, e `instagram_normalizado` se o usuário não aparecer

- [ ] **Step 1: Testes que falham:**
  - `montarInstrucao({nome:'Ana', empresa:'', ...})` contém "Nome: Ana" e "Empresa: não informado", e não contém `{remetente_`
  - Gemini 429 → `{ ok: false, motivo: 'limite' }`
  - JSON inválido na resposta → `{ ok: false, motivo: 'erro' }`
  - `descartarInventado` com telefone `+5515911112222` que não está no material → `null`; com os dígitos no material → mantém
  - o pedido enviado ao Gemini não tem a chave na URL de log (a chave vai no cabeçalho `x-goog-api-key`)
- [ ] **Step 2:** Implementar. Os testes passam.
- [ ] **Step 3:** Teste de verdade (manual): um script `scripts/testar-ia.ts` com um lead fictício imprime a mensagem gerada. O Mario lê e diz se soa natural. Se não soar, ajustar `prompts/voz.md` antes de seguir.
- [ ] **Step 4:** Commit: "Análise com IA, com mensagem padrão quando a IA falha".

---

### Aula 1: Primeira rota, `GET /api/saude` — AULA

**Files:** Create: `server/rotas/saude.ts`, `tests/rotas/saude.test.ts` (o teste é do Claude), `docs/aulas/01-primeira-rota.md`

**Interfaces:** Produces: `rotasSaude: Hono<Ambiente>`, montada em `app.route('/saude', rotasSaude)`. Sem login. Responde `200 { "ok": true, "versao": "2.0.0", "hora": <ISO> }`.

- [ ] **Step 1:** O Claude escreve o teste (status 200, `ok: true`, `hora` como data válida) e a aula. O teste falha.
- [ ] **Step 2:** O Mario cria a rota guiado. O teste passa, abre `/api/saude` no navegador e faz a mesma chamada no Postman.
- [ ] **Step 3:** Quebrar: trocar para `c.json(..., 500)`, ver o teste e o Postman, e desfazer. Explicar: método, URL, status, cabeçalho `content-type` e corpo.
- [ ] **Step 4:** Commit do Mario: "Rota de saúde da API".

### Aula 2: `GET /api/leads` e `GET /api/leads/:id` — AULA

**Files:** Create: `server/rotas/leads.ts`, `tests/rotas/leads-listar.test.ts`, `docs/aulas/02-listar-leads.md`

**Interfaces:**
- Consumes: `autenticar`, `daConta`, `responderErro`
- Produces: `rotasLeads: Hono<Ambiente>` em `/leads`. Filtros zod: `etapa`, `classificacao`, `nota_min` (0–100), `enviado` (`sim|nao`), `pagina` (≥1, 50 por página). Resposta `{ leads: Lead[], pagina, total }`, ordenada por `nota desc`. `:id` inexistente → 404 `lead_nao_encontrado`, "Não achei esse lead."

- [ ] **Step 1:** O Claude escreve os testes (com `daConta` falso): sem token → 401; `nota_min=abc` → 400 com `campos.nota_min`; filtro aplicado; 404. Coloca 5 leads de exemplo no banco do Mario.
- [ ] **Step 2:** O Mario implementa guiado. Testa no Postman com o token copiado da sessão (a aula explica como pegar).
- [ ] **Step 3:** Quebrar: tirar o token (401), mandar `nota_min=abc` (400) e pedir um id aleatório (404). Explicar a diferença entre 400, 401 e 404 como para um cliente.
- [ ] **Step 4:** Commit do Mario.

---

### Tarefa 8: Rotas de busca e análise, e limite de uso

**Files:**
- Create: `server/rotas/buscas.ts`, `server/limites.ts`, `server/leads/salvarBusca.ts`, `tests/rotas/buscas.test.ts`, `tests/rotas/analisar.test.ts`
- Modify: `server/rotas/leads.ts` (acrescentar `POST /:id/analisar`; o Mario já conhece o arquivo)

**Interfaces:**
- Consumes: `FonteDeEmpresas`, `calcularNota`, `avaliarConfianca`, `acharDuplicado`, `analisarSite`, `analisarComIa`, `mensagemPadrao`, `daConta`
- Produces:
  - `POST /api/buscas` `{cidade: string(2..80), nicho: string(2..60), quantidade: int(1..30)}` → 201 `{ leads, aviso? }`. Na demonstração (`anonimo`), devolve a busca de exemplo guardada, sem chamar o mapa.
  - `POST /api/leads/:id/analisar` → 200 `{ lead, avisoIa? }`. Na demonstração, devolve a análise pronta do seed. Sem perfil preenchido → 422 `perfil_incompleto`, "Preencha 'Meu perfil' antes de analisar com IA."
  - `verificarLimite(ownerId: string, tipo: 'busca'|'analise'|'envio'): Promise<boolean>`, com 10 buscas, 60 análises e 60 envios por hora. Acima disso: 429 `limite_atingido`, "Você chegou ao limite de N por hora. Tente de novo às HH:MM."
  - `salvarBusca(ownerId, empresas: EmpresaBruta[], cidade, nicho)`: faz upsert por `(owner_id, osm_type, osm_id)` sem mexer em `etapa`, calcula a nota, a confiança e o duplicado

- [ ] **Step 1: Testes que falham:**
  - Review Focus 1: fonte lança `CidadeNaoEncontrada` → 404 `cidade_nao_encontrada` com a mensagem do Review Focus
  - Review Focus 2: `MapaIndisponivel` com cache vencido → 201 com `aviso`; sem cache → 502 `mapa_indisponivel`
  - `quantidade: 50` → 400 com `campos.quantidade`
  - 11ª busca na hora → 429
  - busca repetida não muda a `etapa` de um lead já `contatado`
  - análise com a IA falhando → 200, `mensagem` = `mensagemPadrao(...)` e `avisoIa` = "Não consegui usar a IA agora (limite do plano grátis). Usei a mensagem padrão."
- [ ] **Step 2:** Implementar. Os testes passam.
- [ ] **Step 3:** Commit: "Busca e análise pela API".

### Tarefa 9: Telas base, login, demonstração e perfil

**Files:**
- Create: `src/lib/api.ts`, `src/lib/supabase.ts`, `src/paginas/Entrar.tsx`, `src/paginas/MeuPerfil.tsx`, `src/componentes/Layout.tsx`, `src/componentes/FaixaDemo.tsx`, `server/rotas/perfil.ts`, `server/demo/criarDemo.ts`, `server/demo/dados.ts`, `tests/demo/criarDemo.test.ts`

**Interfaces:**
- Produces:
  - `api<T>(metodo, caminho, corpo?): Promise<T>`, que manda o token da sessão e lança `ErroApi { status, codigo, mensagem, campos? }`
  - `GET/PUT /api/perfil` `{nome(1..60), empresa(0..80), oferta(3..120), cidade(0..60), exemplosTexto(0..2000)}`
  - `POST /api/demo/iniciar` (precisa estar autenticado e `anonimo`, senão 403): chama `criarDemo(ownerId)` uma vez só (se já existe perfil, não faz nada)
  - `criarDemo(ownerId)`: cria o perfil fictício ("Bia", "Bia Sites", "sites para comércio local", "Sorocaba"); 15 leads fictícios com nomes claramente inventados ("Padaria Exemplo do Centro"...), com a análise e a IA prontas; a busca de exemplo; a integração apontando para `/api/crm-teste/<ownerId>/webhook` com segredo gerado; 2 envios `enviado`, 1 `erro_aguardando` (500) e 1 `erro_definitivo` (422, telefone sem DDD)
  - Tela Entrar: e-mail e senha, e o botão "Ver demonstração" (`signInAnonymously` → `POST /api/demo/iniciar`)
  - Layout: menu com Buscar, Leads, Integração, CRM de teste, API e Meu perfil. Na demonstração, a faixa da §5.1.

- [ ] **Step 1: Teste que falha:** `criarDemo` chamado duas vezes cria os dados uma vez só; os envios têm os 4 status esperados; nenhum lead do seed tem telefone real (todos começam com `+5515900000`).
- [ ] **Step 2:** Implementar. Os testes passam. Conferir na mão: entrar como Mario e como demonstração, e ver a faixa só na demonstração.
- [ ] **Step 3:** Commit: "Login, demonstração e perfil".

### Tarefa 10: Telas Buscar e Leads

**Files:** Create: `src/paginas/Buscar.tsx`, `src/paginas/Leads.tsx`, `src/componentes/PainelLead.tsx`, `src/componentes/SeloConfianca.tsx`, `src/lib/whatsapp.ts`, `tests/lib/whatsapp.test.ts`

**Interfaces:**
- Consumes: `GET/PATCH /api/leads`, `POST /api/buscas`, `POST /api/leads/:id/analisar`. Enviar para o CRM entra depois da Aula 5. Até lá, o botão aparece desabilitado com a dica "disponível depois da aula 5".
- Produces: `linkWhatsapp(telefone: string, mensagem: string): string | null` (port de `whatsapp.py`, usando o número já normalizado)

- [ ] **Step 1:** Teste: `linkWhatsapp('+5515998765432','Oi')` → `'https://wa.me/5515998765432?text=Oi'`; telefone vazio → `null`.
- [ ] **Step 2:** Implementar as telas conforme a §5.2, itens 1 e 2. A análise em lote chama `/analisar` um por vez e mostra "Analisando 3 de 20". Se receber 429, para e mostra a mensagem.
- [ ] **Step 3:** Conferir na mão na conta real: buscar "Sorocaba"/"padaria" com 10 leads, analisar 3, mudar a etapa e abrir o WhatsApp.
- [ ] **Step 4:** Commit: "Telas de busca e de leads".

---

### Aula 3: Chave de API — AULA

**Files:** Create: `server/rotas/chaves.ts`, `server/auth/chaves.ts`, `tests/rotas/chaves.test.ts`, `docs/aulas/03-chave-de-api.md`. Modify: `server/auth/autenticar.ts` (trocar o stub).

**Interfaces:**
- Produces:
  - `gerarChave(): { chave: string; prefixo: string; hash: string }`: `lr_` + 32 bytes em base64url; `prefixo` = os 8 primeiros caracteres depois de `lr_`; `hash` = SHA-256 em hex
  - `validarChave(chave): Promise<{ ownerId: string } | null>`: busca pelo hash com `clienteServico()`, ignora as revogadas e atualiza `ultimo_uso_em`
  - `POST /api/chaves` → 201 `{ chave, prefixo }` (única vez que a chave aparece); `GET` → `[{ id, prefixo, criado_em, ultimo_uso_em }]`; `DELETE /:id` → 204 (preenche `revogada_em`)
- [ ] **Step 1:** O Claude escreve os testes: a chave começa com `lr_`; o hash guardado não é igual à chave; uma chave revogada dá 401; `GET /api/leads` com uma chave válida devolve os leads do dono.
- [ ] **Step 2:** O Mario implementa guiado. Na aula entra: por que só o hash fica guardado (igual senha), por que `daConta` com a chave de serviço precisa sempre do filtro, e o que acontece se esquecer.
- [ ] **Step 3:** Quebrar: revogar a chave e chamar de novo (401); trocar uma letra da chave (401).
- [ ] **Step 4:** Commit do Mario. Tela API (Tarefa 11) depois.

### Aula 4: `PATCH /api/leads/:id` com validação — AULA

**Files:** Modify: `server/rotas/leads.ts`. Create: `tests/rotas/leads-editar.test.ts`, `docs/aulas/04-editar-lead.md`

**Interfaces:** Produces: corpo zod `.strict()` com os campos da §7.2. `etapa` só aceita os 5 valores. Ao entrar em `contatado` ou `respondeu` sem `ultimo_contato_em`, ele é preenchido com agora. Campos de contato editados entram em `editados` e a confiança é recalculada com `avaliarConfianca`. Telefone editado passa por `normalizarTelefone`; se ficar inválido → 400 `campos.telefone` "Telefone precisa ter DDD, ex.: (15) 99876-5432.". Campo desconhecido → 400.
- [ ] **Step 1:** O Claude escreve os testes de cada regra acima, mais o 404.
- [ ] **Step 2:** O Mario implementa guiado e testa no Postman. A tela de Leads passa a usar a rota.
- [ ] **Step 3:** Quebrar: `etapa: "ganhou"` (400 com o campo); `{ "cor": "azul" }` (400); explicar por que o `.strict()` existe.
- [ ] **Step 4:** Commit do Mario.

### Aula 5: `POST /api/leads/enviar` e `GET /api/envios` — AULA

**Files:** Create: `server/rotas/envios.ts`, `server/webhook/payload.ts`, `server/webhook/entregar.ts`, `tests/rotas/enviar.test.ts`, `tests/webhook/payload.test.ts`, `docs/aulas/05-enviar-leads.md`

**Interfaces:**
- Produces:
  - `montarPayload(lead): { evento: 'lead.enviado'; enviado_em: string; lead: {...§7.3} }`, com `osm_url` = `https://www.openstreetmap.org/<type>/<id>`
  - `entregar(envioId: string): Promise<void>`: monta o payload do lead **atual**, chama `buscarSeguro` (POST, timeout 10000 ms, maxBytes 64 KB, `exigirHttps` nas contas reais, 0 redirecionamentos), grava em `envio_tentativas` e atualiza o envio. Nesta aula: sem assinatura e sem regra de nova tentativa (sucesso 2xx → `enviado`; senão `erro_aguardando`).
  - `POST /api/leads/enviar` → 202 `{criados:[{lead_id, envio_id}], ignorados:[{lead_id, motivo:'ja_enviado', envio_id}]}`; todos ignorados → 409 `ja_enviado`; sem URL configurada → 422 `sem_webhook`. Os envios ficam `pendente`, e `entregar` roda para cada um antes de responder (no máximo 10 por chamada, senão 400).
  - `GET /api/envios?status=&lead_id=`, `GET /api/envios/:id` (com as tentativas)
- [ ] **Step 1:** O Claude escreve os testes: 202 com criados e ignorados; 409; 422; `forcar: true` cria outro envio; o payload tem os campos da §7.3.
- [ ] **Step 2:** O Mario implementa guiado. Como o CRM de teste ainda não existe, a aula usa um endereço público de inspeção de webhooks (ex.: webhook.site) para ver o pedido chegando. A aula avisa para mandar só lead fictício.
- [ ] **Step 3:** Quebrar: enviar o mesmo lead duas vezes (409), apagar a URL (422) e explicar 202 × 201.
- [ ] **Step 4:** Commit do Mario. O botão "Enviar para o CRM" da tela Leads é ligado.

### Aula 6: O CRM de teste recebendo — AULA

**Files:** Create: `server/rotas/crmTeste.ts`, `tests/rotas/crmTeste.test.ts`, `docs/aulas/06-crm-de-teste.md`

**Interfaces:** Produces: `POST /api/crm-teste/:conta/webhook` (público, usa `clienteServico`), que grava em `crm_teste_recebidos` e responde conforme `crm_teste_config.modo`: `aceitar` → 200 `{recebido:true}`; `erro_500` → 500; `recusar_422` → 422 `{erro:"telefone sem DDD"}`; `lento` → espera 12 s; `instavel` → 50% de 500 (aleatoriedade injetável no teste); `assinatura_401` → 401. `GET/PUT /api/crm-teste/modo`, `GET /api/crm-teste/recebidos` (autenticados). Conta inexistente → 404.
- [ ] **Step 1:** O Claude escreve um teste por modo, mais o 404.
- [ ] **Step 2:** O Mario implementa guiado. A integração passa a apontar para o próprio CRM de teste.
- [ ] **Step 3:** Quebrar: modo `erro_500` e ver o envio virar `erro_aguardando` com a tentativa registrada.
- [ ] **Step 4:** Commit do Mario.

### Aula 7: Assinatura HMAC — AULA

**Files:** Create: `server/webhook/assinatura.ts`, `tests/webhook/assinatura.test.ts`, `docs/aulas/07-assinatura.md`. Modify: `entregar.ts`, `crmTeste.ts`, `server/rotas/integracao.ts` (criar: `GET/PUT /api/integracao`, `POST /api/integracao/segredo`, `POST /api/integracao/testar`).

**Interfaces:**
- Produces:
  - `assinar(segredo: string, timestamp: number, corpo: string): string` → `'sha256=' + hex(HMAC-SHA256(segredo, `${timestamp}.${corpo}`))`
  - `conferirAssinatura(segredo, timestamp, corpo, recebida: string, agora: number): 'ok'|'invalida'|'expirada'` (mais de 300 s de diferença = expirada; comparação com `timingSafeEqual`)
  - Cabeçalhos da §7.3 em toda entrega. O CRM de teste confere a assinatura: se falhar, responde 401 e grava `assinatura_ok: false`.
  - `PUT /api/integracao` na demonstração com uma URL diferente da do CRM de teste → 403 `demo_url_travada`, "Na demonstração o envio vai só para o CRM de teste." Conta real: só `https`, validada com `buscarSeguro` no "Testar conexão".
  - `POST /api/integracao/testar` manda o evento `ping` e devolve `{ status, duracaoMs, resposta }`
- [ ] **Step 1:** O Claude escreve os testes: um vetor fixo (`assinar('segredo', 1700000000, '{"a":1}')` com o hex calculado no próprio teste via `crypto`); corpo alterado → `invalida`; timestamp antigo → `expirada`; demonstração → 403.
- [ ] **Step 2:** O Mario implementa guiado. Assina na saída e confere na entrada.
- [ ] **Step 3:** Quebrar: gerar um segredo novo no LeadRanker sem atualizar o CRM de teste → 401 → ler o erro na tela. Explicar por que se assina `timestamp.corpo` e não só o corpo.
- [ ] **Step 4:** Commit do Mario.

### Aula 8: Idempotência — AULA

**Files:** Modify: `server/rotas/crmTeste.ts`. Create: `tests/rotas/idempotencia.test.ts`, `docs/aulas/08-idempotencia.md`

**Interfaces:** Produces: o CRM de teste procura `Idempotency-Key` entre os recebidos **aceitos** (`status_respondido` 2xx) da conta. Se achar, grava com `repetido: true` e responde 200 `{recebido:true, repetido:true}` sem processar de novo. As tentativas que antes tinham recebido 422 ou 500 não contam (§7.3).
- [ ] **Step 1:** O Claude escreve os testes: a mesma chave duas vezes depois de um 200 → a segunda vem como `repetido: true`; a mesma chave depois de um 422 → processa normalmente.
- [ ] **Step 2:** O Mario implementa guiado.
- [ ] **Step 3:** Quebrar: reenviar no Postman o mesmo corpo, com os mesmos cabeçalhos, três vezes, e ver só um lead "criado" no CRM de teste. Explicar o que aconteceria num CRM sem isso (lead duplicado no funil do vendedor).
- [ ] **Step 4:** Commit do Mario.

### Aula 9: Erros e novas tentativas — AULA

**Files:** Create: `server/webhook/tentativas.ts`, `server/webhook/explicarErro.ts`, `tests/webhook/tentativas.test.ts`, `tests/webhook/explicarErro.test.ts`, `docs/aulas/09-erros-e-tentativas.md`. Modify: `entregar.ts`, `server/rotas/envios.ts` (`POST /:id/reenviar`).

**Interfaces:**
- Produces:
  - `deveTentarDeNovo(status: number|null, erroCodigo: 'timeout'|'rede'|'dns'|null): boolean`: true para timeout, rede, 408, 429 e 5xx; false para os outros 4xx e para dns
  - `proximaTentativa(numeroFeito: number, agora: Date): Date | null`: esperas de 1, 5, 15 e 60 min depois das tentativas 1 a 4; depois da 5ª → `null`, e o envio vira `desistiu`
  - `explicarErro(status, erroCodigo, proximaEm: Date|null): { motivo: string; oQueFazer: string }`: os textos exatos da tabela 7.4, com `HH:MM` em `America/Sao_Paulo`
  - `entregar` aplica: 2xx → `enviado`; tenta de novo → `erro_aguardando` com `proxima_tentativa_em`; não tenta → `erro_definitivo`
  - `POST /api/envios/:id/reenviar` → 202 e roda `entregar` na hora; já `enviado` → 409 `ja_entregue`
- [ ] **Step 1:** O Claude escreve os testes: a tabela inteira de `deveTentarDeNovo`; a sequência de `proximaTentativa`; cada linha da tabela 7.4 em `explicarErro`.
- [ ] **Step 2:** O Mario implementa guiado. Depois o Claude monta a tela Integração (Tarefa 11) usando esses dados.
- [ ] **Step 3:** Quebrar: modo `recusar_422` → `erro_definitivo` com "Reenviar sem corrigir vai dar o mesmo erro." → corrigir o telefone do lead (Aula 4) → reenviar → `enviado`. É o caso completo de suporte.
- [ ] **Step 4:** Commit do Mario.

### Aula 10: Agendador do Supabase chamando a API — AULA

**Files:** Create: `supabase/migrations/0003_agendador.sql`, `server/rotas/interno.ts`, `tests/rotas/interno.test.ts`, `docs/aulas/10-agendador.md`

**Interfaces:**
- Produces:
  - Função SQL `pegar_envios_vencidos(limite int) returns setof envios`: `update envios set status='pendente' where id in (select id from envios where status='erro_aguardando' and proxima_tentativa_em <= now() order by proxima_tentativa_em limit limite for update skip locked) returning *`
  - `POST /api/interno/processar-envios`: exige `Authorization: Bearer ${INTERNO_SECRET}`, senão 401. Chama a função com limite 20 e roda `entregar` para cada um. Responde `{ processados }`.
  - pg_cron a cada minuto: `net.http_post` para `<URL da Vercel>/api/interno/processar-envios`, com o segredo guardado no Vault do Supabase
- [ ] **Step 1:** O Claude escreve os testes: sem segredo → 401; com segredo → chama a função e o `entregar`.
- [ ] **Step 2:** O Mario implementa guiado. Antes do deploy, a aula testa chamando a rota pelo Postman, simulando o agendador.
- [ ] **Step 3:** Review Focus 5: abrir duas abas do SQL do Supabase e rodar `select * from pegar_envios_vencidos(20)` dentro de `begin;` nas duas. A segunda não pode trazer os mesmos ids. Explicar `skip locked`.
- [ ] **Step 4:** Commit do Mario. O agendador só é ligado de verdade na Aula 11, quando já existe a URL de produção.

---

### Tarefa 11: Telas Integração, CRM de teste e API

**Files:** Create: `src/paginas/Integracao.tsx`, `src/componentes/DetalheEnvio.tsx`, `src/paginas/CrmTeste.tsx`, `src/paginas/Api.tsx`

**Interfaces:** Consumes: as rotas das Aulas 3 a 9. Produces: as telas da §5.2, itens 3 a 5. `DetalheEnvio` mostra o JSON enviado, os cabeçalhos (a assinatura aparece com os 12 primeiros caracteres e "…"), a resposta, a linha do tempo das tentativas, o `explicarErro` (vindo da API como campos `motivo` e `oQueFazer` em `GET /api/envios/:id`) e o botão Reenviar. A tela API gera exemplos de curl com a URL atual e `lr_SUA_CHAVE`.
- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** Conferir na mão, na demonstração: ver os 4 envios do seed; mudar o CRM para `erro_500`; enviar um lead; ver `erro_aguardando` com o horário; voltar para `aceitar`; Reenviar; ver `enviado`. Fazer o mesmo caminho na conta real.
- [ ] **Step 3:** Commit: "Telas de integração, CRM de teste e API".

### Tarefa 12: Limpeza da demonstração e README

**Files:** Create: `server/rotas/cronDemo.ts`, `tests/rotas/cronDemo.test.ts`. Modify: `vercel.json` (cron `0 6 * * *` → `/api/interno/limpar-demo`), `README.md`

**Interfaces:** Produces: `GET /api/interno/limpar-demo`, que exige `Authorization: Bearer ${CRON_SECRET}` (senão 401) e apaga pela Admin API os usuários `is_anonymous` criados há mais de 24 h, além dos caches vencidos. Responde `{ apagados }`.
- [ ] **Step 1:** Testes: sem segredo → 401; apaga só os anônimos antigos (Admin API falsa).
- [ ] **Step 2:** Implementar.
- [ ] **Step 3:** Escrever o README conforme a §10, no tom do Mario (primeira pessoa, simples). Mostrar ao Mario antes do commit. Ele aprova ou reescreve trechos.
- [ ] **Step 4:** Commit: "Limpeza da demonstração e README".

### Aula 11: Publicar e investigar em produção — AULA

**Files:** Create: `docs/aulas/11-publicar.md`

- [ ] **Step 1:** O Mario dá push na branch `main` (a aula explica o que vai a público e confere antes que o `.env` não está no commit: `git ls-files | findstr .env` só pode mostrar `.env.example`). Depois dá push na tag `v1-desktop`.
- [ ] **Step 2:** O Mario cria o projeto na Vercel ligado ao repositório e coloca as variáveis da §11 (a aula explica cada uma e por que a chave de serviço nunca vai com `VITE_`).
- [ ] **Step 3:** Ligar o agendador da Aula 10 com a URL de produção e o segredo no Vault.
- [ ] **Step 4:** Teste de ponta a ponta em produção: `GET /api/saude`; entrar na demonstração; forçar um 500; ver a nova tentativa automática acontecer em 1 minuto. Depois, abrir os logs da função na Vercel e achar a linha daquela tentativa.
- [ ] **Step 5:** Quebrar: apagar a `GEMINI_API_KEY` na Vercel, analisar um lead, ver o aviso de mensagem padrão e achar o erro no log. Depois recolocar a chave.
- [ ] **Step 6:** Pronto: link `*.vercel.app` no ar, funcionando na demonstração e na conta real.
