# LeadRanker

Eu tenho a PachBann e preciso achar empresas da minha região que valem uma mensagem. Antes eu fazia isso no Google Maps, uma por uma, e anotava numa planilha. Perdia o histórico, mandava mensagem duas vezes para a mesma empresa e não sabia quem já tinha respondido.

O LeadRanker começou como um app desktop em Python. Esta é a versão web. Ela faz a mesma busca e acrescenta o que faltava: mandar os leads para um CRM e mostrar o que aconteceu quando o envio não chega.

Está no ar em https://leadranker.pachbann.com.br. Tem uma demonstração aberta, com empresas inventadas, para quem quiser testar sem criar conta.

## O que ele faz

Você escolhe a cidade e o nicho (ex.: Sorocaba, padaria). Ele busca as empresas no OpenStreetMap, olha o site de cada uma e dá uma nota de 0 a 100. A nota diz o quanto vale a pena entrar em contato, não se a empresa é boa. Empresa sem site ou com site fraco sobe. Filial de rede grande desce, porque quase nunca contrata nada por conta própria.

Cada lead mostra por que tirou aquela nota. Dá para mudar a etapa (novo, contatado, respondeu...) e mandar para o CRM.

## Por que OpenStreetMap

A API do Google Places é paga e raspar o Google Maps não é uma opção. O OpenStreetMap é aberto e grátis. Os dados às vezes vêm incompletos, mas isso já diz alguma coisa: empresa sem telefone ou site no mapa costuma ter pouca presença digital.

## O que a IA faz e o que ela não faz

A IA usa o Gemini para avaliar a empresa e escrever a mensagem de abordagem, com o Cloudflare Workers AI como reserva opcional. Ela recebe os dados públicos da empresa e o meu perfil (nome, o que eu ofereço, onde atendo) e escreve um texto curto no meu jeito.

Ela não busca empresas, não dá a nota e não inventa telefone, site ou endereço. A busca e a nota são código normal, e dá para ler em `server/`. A mensagem também não sai sozinha: o botão abre o WhatsApp com o texto pronto e quem aperta enviar sou eu.

## Como um lead chega no CRM

```text
LeadRanker                                   CRM
    |                                         |
    |  POST na URL do webhook                 |
    |  corpo: JSON do lead                    |
    |  X-LeadRanker-Assinatura: sha256=...    |
    |  Idempotency-Key: id do envio           |
    | --------------------------------------> |
    |                                         |  confere a assinatura
    |                                         |  já recebeu essa chave? ignora
    |              200 { recebido: true }     |
    | <-------------------------------------- |
    |                                         |
  guarda a tentativa: status, tempo, resposta
```

A assinatura é um HMAC do corpo com um segredo que só o LeadRanker e o CRM conhecem. Se o CRM refaz a conta e bate, ele sabe que a mensagem veio de mim e não foi mexida no caminho.

A `Idempotency-Key` é como o número de um pedido. Se o mesmo envio chegar duas vezes (porque eu reenviei, ou porque a resposta se perdeu), o CRM vê que já aceitou aquele número e não cria o lead duplicado.

Para testar sem ter um CRM, o LeadRanker tem um CRM de teste dentro dele. Na tela CRM de teste você escolhe como ele responde: aceitar, dar erro 500, recusar os dados, demorar demais, ficar instável ou recusar a assinatura. Aí manda leads e vê o que acontece.

## Quando o envio dá erro

Cada envio fica guardado com todas as tentativas. Na tela Integração dá para abrir um envio e ver o JSON que foi, os cabeçalhos, o que o CRM respondeu e o motivo em português.

| O que aconteceu | O que quer dizer | O que eu faço |
|---|---|---|
| 401 ou 403 | O CRM não aceitou a assinatura | Confiro se o segredo é o mesmo nos dois lados |
| 404 | A URL do webhook está errada | Corrijo a URL na tela Integração |
| 400 ou 422 | O CRM recusou os dados do lead (ex.: telefone sem DDD) | Corrijo o lead e reenvio. Reenviar sem corrigir dá o mesmo erro |
| 429 | Mandei rápido demais | Nada. Ele tenta de novo sozinho |
| 500 ou outro 5xx | Erro do lado do CRM | Nada. Ele tenta de novo sozinho |
| Demorou mais de 10 s | O CRM está lento ou fora do ar | Nada. Ele tenta de novo sozinho |
| Não achou o endereço | A URL tem erro de digitação ou o domínio não existe | Corrijo a URL |

Quando o problema é do lado do CRM (lento, fora do ar, 5xx, 429), o LeadRanker tenta de novo depois de 1, 5, 15 e 60 minutos. Se der errado nas 5 tentativas, ele desiste e o envio fica marcado. Quando o problema é nos dados ou na configuração, tentar de novo não adianta, então ele para na primeira e diz o que corrigir. Em qualquer caso tem o botão Reenviar.

## Usando a API

Tudo o que as telas fazem dá para fazer pela API. Na tela API eu gero uma chave e uso no cabeçalho.

`GET /api/leads/resumo` devolve o total de leads e a contagem por etapa da conta logada.

```bash
# leads quentes
curl "https://SEU-ENDERECO/api/leads?classificacao=quente" \
  -H "Authorization: Bearer lr_SUA_CHAVE"

# mudar a etapa de um lead
curl -X PATCH https://SEU-ENDERECO/api/leads/ID_DO_LEAD \
  -H "Authorization: Bearer lr_SUA_CHAVE" \
  -H "Content-Type: application/json" \
  -d '{"etapa": "contatado"}'

# mandar para o CRM (até 10 por vez)
curl -X POST https://SEU-ENDERECO/api/leads/enviar \
  -H "Authorization: Bearer lr_SUA_CHAVE" \
  -H "Content-Type: application/json" \
  -d '{"lead_ids": ["ID_DO_LEAD"]}'

# excluir leads (até 50 por vez, não tem volta)
curl -X POST https://SEU-ENDERECO/api/leads/excluir \
  -H "Authorization: Bearer lr_SUA_CHAVE" \
  -H "Content-Type: application/json" \
  -d '{"lead_ids": ["ID_DO_LEAD"]}'

# envios que deram erro
curl "https://SEU-ENDERECO/api/envios?status=erro_definitivo" \
  -H "Authorization: Bearer lr_SUA_CHAVE"

# reenviar
curl -X POST https://SEU-ENDERECO/api/envios/ID_DO_ENVIO/reenviar \
  -H "Authorization: Bearer lr_SUA_CHAVE"
```

O envio responde 202 e não 201. 201 quer dizer "criei". 202 quer dizer "aceitei, mas pode terminar depois", porque a entrega pode precisar de mais tentativas.

Os erros sempre voltam no mesmo formato:

```json
{ "erro": { "codigo": "sem_webhook", "mensagem": "Configure a URL do webhook na tela Integração antes de enviar." } }
```

## Rodando na sua máquina

Precisa de Node 22 ou mais novo e de um projeto no Supabase.

```bash
npm install
cp .env.example .env   # preencha com as suas chaves
npm run dev
```

As tabelas estão em `supabase/migrations/`. Os testes rodam com `npm test`.

Feito com React, Vite, Tailwind, Hono (a API, numa função da Vercel), Supabase (banco e login), Gemini e Cloudflare Workers AI (reserva ativada com `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN`).

## A versão antiga

O app desktop em Python continua no histórico do repositório, na tag `v1-desktop`.
