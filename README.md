# LeadRanker

Eu tenho a PachBann e preciso achar empresas da região que valem uma mensagem. Fazia isso no Google Maps, uma por uma, anotando numa planilha. Funcionava mal: eu perdia o histórico e não sabia quem já tinha respondido.

Então fiz o LeadRanker. Eu digito o ramo e a cidade, ele procura no mapa, dá uma nota para cada empresa e já deixa a mensagem escrita. Quem lê e envia sou eu.

**Dá para testar agora: https://leadranker.pachbann.com.br**. É só clicar em "Ver demonstração". Não precisa criar conta, as empresas são inventadas e tudo some em 24 horas.

![Resultado de uma busca: cada empresa é uma loja na rua, com a nota na placa](docs/imagens/rua.webp)

## De cara nova

A primeira versão era um programa em Python que só abria no meu computador. Agora é um site, funciona no celular também, e o resultado da busca é uma rua em 3D. Cada empresa é uma loja, a vitrine muda com o ramo e a nota fica na placa. No modo escuro anoitece e as lojas acendem. Em aparelho mais fraco a rua aparece desenhada, sem 3D, para não travar.

| A mensagem | O motivo da nota |
|---|---|
| ![Ficha de uma padaria com a mensagem pronta e o botão do WhatsApp](docs/imagens/mensagem.webp) | ![As quatro partes da nota 82, cada uma com o motivo](docs/imagens/nota.webp) |

<img src="docs/imagens/celular-noite.webp" alt="O LeadRanker no celular, no modo escuro" width="300">

## Como a nota funciona

Vai de 0 a 100 e responde uma pergunta só: vale a pena falar com essa empresa agora? Não diz se a empresa é boa.

| Parte | Vale até | O que conta |
|---|---|---|
| Dá para falar com ela? | 30 | WhatsApp ou telefone. Só Instagram ou formulário vale menos |
| Combina com o que eu vendo? | 30 | A IA compara a empresa com o meu perfil e precisa mostrar a prova |
| Está funcionando? | 20 | O site abre, tem WhatsApp, o cadastro do mapa é recente |
| Os dados são confiáveis? | 20 | De onde veio cada dado e há quanto tempo foi atualizado |

De 70 para cima é quente. Empresa sem nenhum contato nunca passa de 49. Franquia de marca conhecida para em 25, porque quem decide é a matriz.

A conta é código comum, sem IA: está em [`server/nota/calcularNota.ts`](server/nota/calcularNota.ts).

## Onde entra a IA

Em duas coisas: dizer se a empresa combina com o que eu vendo e escrever o rascunho da mensagem. Uso o Gemini, com o Cloudflare Workers AI de reserva para quando ele está lotado.

Para dizer que combina, ela tem que copiar um trecho do site ou dos dados da empresa como prova. Sem prova, a resposta vira "incerto". E se as duas falharem, a ficha usa uma mensagem padrão e avisa.

Ela não procura empresa, não calcula a nota e não envia nada.

## De onde vêm as empresas

O Google Places é pago, e raspar o Google Maps não é uma opção. Os dados do Overture Maps são abertos e quase todas as empresas vêm com telefone: baixei os do Brasil e separei um arquivo por cidade (`scripts/polos`). Se a cidade não tem arquivo ou ele falha, a busca usa o OpenStreetMap. Dado aberto também erra. Por isso a ficha deixa corrigir os dados na mão e mostra de onde veio cada um.

## Mandando para um CRM

Dá para mandar as empresas para um CRM por webhook, com assinatura e sem duplicar. Se o CRM cair, ele tenta de novo sozinho até 5 vezes. Se o erro for no dado ou na URL, ele para e diz o que corrigir.

Quem não tem CRM pode usar o de teste, que vem dentro do site. Você escolhe como ele responde (aceitar, dar erro 500, demorar demais...) e vê o que acontece.

Os detalhes estão em [docs/crm.md](docs/crm.md). A API está em [docs/api.md](docs/api.md).

## Rodando na sua máquina

Precisa de Node 22 ou mais novo e de um projeto no Supabase.

```bash
git clone https://github.com/thesukinho291/LeadRanker.git
cd LeadRanker
npm install
cp .env.example .env
npm run dev
```

No Supabase:

1. Rode os arquivos de `supabase/migrations/` em ordem. O `0006` chama o meu endereço a cada minuto para reenviar o que falhou: troque pelo seu antes de rodar e guarde o `INTERNO_SECRET` no Vault, com o nome `interno_secret`.
2. Ligue o login anônimo (é ele que abre a demonstração) e o login com Google.
3. Em Auth Hooks, aponte o "Before User Created" para `antes_de_criar_usuario` e ponha o seu e-mail na tabela `emails_permitidos`. Fora a demonstração, só entra quem está nela.

No `.env`, o mínimo são as chaves do Supabase. Sem a do Gemini ele funciona, só que com a mensagem padrão. Cloudflare e Tavily são opcionais.

Os testes rodam com `npm test`.

## Feito com

React, TypeScript, Vite, Tailwind e Three.js na tela. Hono na API, rodando na Vercel. Supabase no banco e no login.

| Pasta | O que tem |
|---|---|
| `src/` | As telas. A rua em 3D fica em `src/rua/` |
| `server/` | A API: busca, nota, IA e envio para o CRM |
| `supabase/migrations/` | As tabelas e as regras do banco |
| `tests/` | Os testes |

O programa antigo em Python continua guardado na tag [`v1-desktop`](https://github.com/thesukinho291/LeadRanker/tree/v1-desktop).

Achou um erro? Abre uma [issue](https://github.com/thesukinho291/LeadRanker/issues) que eu olho.
