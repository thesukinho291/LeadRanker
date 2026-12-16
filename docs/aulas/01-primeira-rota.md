# Aula 1: a primeira rota da API (`GET /api/saude`)

## Antes de tudo: o que é uma API REST, em 1 minuto

Uma **API** é um jeito de um programa conversar com outro. Uma tela pede uma coisa, o servidor responde.

Essa conversa acontece por **HTTP**, o mesmo protocolo que o navegador usa para abrir sites. Todo pedido HTTP tem:

| Parte | O que é | Exemplo |
|---|---|---|
| **Método** | o que você quer fazer | `GET` (ler), `POST` (criar), `PATCH` (alterar), `DELETE` (apagar) |
| **Endereço (URL)** | sobre o que é o pedido | `/api/leads/123` |
| **Cabeçalhos** | informações extras | `Authorization: Bearer ...` (quem é você) |
| **Corpo** | os dados que você manda (no POST e no PATCH) | `{ "etapa": "contatado" }` |

E toda resposta tem:

| Parte | O que é | Exemplo |
|---|---|---|
| **Status** | um número que diz como foi | `200` deu certo, `404` não achei, `500` deu erro no servidor |
| **Cabeçalhos** | informações extras | `content-type: application/json` |
| **Corpo** | a resposta em si | `{ "ok": true }` |

**REST** é só um jeito organizado de usar isso: cada coisa (lead, envio) tem um endereço, e o método diz o que fazer com ela. `GET /api/leads` lista os leads, e `PATCH /api/leads/123` altera o lead 123.

**JSON** é o formato dos dados: chaves e valores entre `{ }`. É o que a API manda e recebe.

## O que vamos fazer hoje

Uma rota bem simples: `GET /api/saude`. Ela só responde "estou de pé". Parece bobo, mas toda API de verdade tem uma rota assim. É a primeira coisa que o suporte testa quando um cliente diz "a integração parou": se `/saude` não responde, o problema é o servidor, não o cliente.

A resposta vai ser:

```json
{ "ok": true, "versao": "2.0.0", "hora": "2026-12-17T13:00:00.000Z" }
```

## Passo 1: escrever o teste primeiro

Vamos fazer do jeito profissional: primeiro um **teste** que diz o que a rota tem que fazer. Ele vai falhar, porque a rota ainda não existe. Depois você cria a rota e ele passa.

Crie o arquivo `tests/rotas/saude.test.ts` e cole:

```ts
import { describe, expect, it } from 'vitest'
import { app } from '../../server/app'

describe('GET /api/saude', () => {
  it('responde 200 dizendo que está de pé', async () => {
    const resposta = await app.request('/api/saude')   // faz um GET, como o navegador faria

    expect(resposta.status).toBe(200)                   // 200 = deu certo
    const corpo = await resposta.json()                 // lê o JSON da resposta
    expect(corpo.ok).toBe(true)
    expect(corpo.versao).toBe('2.0.0')
    expect(new Date(corpo.hora).toString()).not.toBe('Invalid Date') // hora é uma data de verdade
  })
})
```

Rode no terminal:

```
npx vitest run tests/rotas/saude.test.ts
```

**Tem que falhar**, com o status vindo `404` em vez de `200`. Faz sentido: a rota não existe, e a API responde "não achei", aquele 404 que eu já deixei pronto no `server/app.ts`.

## Passo 2: criar a rota

Crie o arquivo `server/rotas/saude.ts` e cole:

```ts
import { Hono } from 'hono'
import type { Ambiente } from '../tipos'

export const rotasSaude = new Hono<Ambiente>()

// GET /api/saude: "o servidor está de pé?"
rotasSaude.get('/', (c) => {
  return c.json({
    ok: true,
    versao: '2.0.0',
    hora: new Date().toISOString(),
  })
})
```

O que cada parte faz:
- `new Hono()` cria um grupo de rotas. O **Hono** é a biblioteca que recebe os pedidos e chama a função certa.
- `.get('/', ...)` diz: "quando chegar um **GET** neste endereço, roda esta função".
- `c` é o **contexto**: tudo sobre o pedido que chegou (`c.req`) e as ferramentas para responder (`c.json`).
- `c.json({...})` responde com JSON e status 200 (o padrão).

Agora ligue esse grupo no app. Abra `server/app.ts` e:

1. Lá em cima, junto com os outros `import`, cole:
   ```ts
   import { rotasSaude } from './rotas/saude'
   ```
2. Logo abaixo da linha `export const app = ...`, cole:
   ```ts
   app.route('/saude', rotasSaude)
   ```

O `app` já tem o prefixo `/api`, então `/saude` vira `/api/saude`.

Rode o teste de novo. **Tem que passar.**

## Passo 3: ver de verdade

1. `npm run dev`
2. No navegador: `http://localhost:5173/api/saude`. Você vê o JSON.
3. No **Postman**: New → HTTP → método `GET` → URL `http://localhost:5173/api/saude` → **Send**. Repare no status (`200 OK`), no tempo e na aba **Headers** da resposta (`content-type: application/json`).

Salve esse pedido numa coleção chamada **LeadRanker**. Ela vai crescer a cada aula.

## Passo 4: quebrar de propósito

Em `server/rotas/saude.ts`, troque a linha do `return` por:

```ts
return c.json({ ok: false, versao: '2.0.0', hora: new Date().toISOString() }, 500)
```

(O segundo valor do `c.json` é o status.)

- Rode o teste: ele falha e mostra `expected 500 to be 200`.
- Mande de novo no Postman: o status vem `500 Internal Server Error`, em vermelho.

Isso é o que um cliente veria se o servidor estivesse com problema. Desfaça a mudança e confira que o teste voltou a passar.

## Passo 5: salvar (commit)

```
git add tests/rotas/saude.test.ts server/rotas/saude.ts server/app.ts
git commit -m "Rota de saúde da API"
```

## Perguntas para conferir

1. Qual é a diferença entre o método e o status?
2. Por que o teste deu **404** antes de você criar a rota?
3. Se um cliente diz "a integração parou" e `/api/saude` responde 200, onde você procuraria o problema primeiro?
