# Como uma empresa chega no CRM

O envio é um `POST` na URL do webhook, com os dados da empresa em JSON.
Para empresas do Overture, `lead.origem` é `overture` e `lead.osm_url` é uma string vazia.

```text
LeadRanker                                   CRM
    |                                         |
    |  POST na URL do webhook                 |
    |  corpo: JSON do lead                    |
    |  X-LeadRanker-Evento                    |
    |  X-LeadRanker-Timestamp                 |
    |  X-LeadRanker-Assinatura: sha256=...    |
    |  Idempotency-Key: id do envio           |
    | --------------------------------------> |
    |                                         |  confere a assinatura
    |                                         |  já recebeu essa chave? ignora
    |              resposta 2xx               |
    | <-------------------------------------- |
    |                                         |
  guarda a tentativa: status, tempo, resposta
```

## Conferindo a assinatura

É um HMAC-SHA256 de `timestamp.corpo`, com um segredo que só os dois lados conhecem. O segredo aparece na tela do CRM, em "Para quem programa".

```js
import { createHmac, timingSafeEqual } from 'node:crypto'

function assinaturaConfere(segredo, timestamp, corpo, recebida) {
  const conta = 'sha256=' + createHmac('sha256', segredo).update(`${timestamp}.${corpo}`).digest('hex')
  const a = Buffer.from(conta)
  const b = Buffer.from(recebida)
  return a.length === b.length && timingSafeEqual(a, b)
}
```

O `corpo` precisa ser o texto exato que chegou, antes de virar objeto. Recuse também se o timestamp tiver mais de 5 minutos. Assim ninguém copia um pedido e manda de novo mais tarde.

## Sem duplicar

A `Idempotency-Key` funciona como o número de um pedido. Se o mesmo envio chegar duas vezes, porque eu reenviei ou porque a resposta se perdeu, o CRM vê que já tem aquele número e não cria de novo.

## Quando dá erro

Cada envio guarda todas as tentativas. Na tela do CRM dá para abrir e ver o JSON, os cabeçalhos, a resposta e o motivo em português.

| O que aconteceu | O que quer dizer | O que fazer |
|---|---|---|
| 401 ou 403 | O CRM não aceitou a assinatura | Conferir se o segredo é o mesmo nos dois lados |
| 404 | A URL está errada | Corrigir a URL |
| 400 ou 422 | O CRM recusou os dados | Corrigir os dados e reenviar |
| 429 | Muitos pedidos em pouco tempo | Nada, ele tenta de novo |
| 5xx | Erro do lado do CRM | Nada, ele tenta de novo |
| Mais de 10 segundos sem resposta | O CRM está lento ou fora do ar | Nada, ele tenta de novo |
| Endereço não encontrado | A URL tem erro ou o domínio não existe | Corrigir a URL |

As novas tentativas saem depois de 1, 5, 15 e 60 minutos. Se a quinta falhar, ele desiste e o envio fica marcado. O botão Reenviar continua lá.

Quando o problema é no dado ou na configuração, ele para na primeira. Mandar a mesma coisa de novo daria o mesmo erro.
