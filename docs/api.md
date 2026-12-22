# API

Crie uma chave na tela da API, dentro de Conta, e mande no cabeçalho. Ela aparece uma vez só, então copie na hora.

```text
Authorization: Bearer lr_SUA_CHAVE
```

| Rota | O que faz |
|---|---|
| `POST /api/buscas` | Procura empresas no mapa e salva (até 30 por busca) |
| `GET /api/polos` | Sugere até 5 cidades para a oferta da conta |
| `GET /api/leads` | Lista as empresas |
| `GET /api/leads/resumo` | Total e quantidade por etapa |
| `GET /api/leads/:id` | Uma empresa |
| `PATCH /api/leads/:id` | Muda a etapa ou corrige os dados |
| `POST /api/leads/:id/analisar` | Lê o site, refaz a nota e escreve a mensagem |
| `POST /api/leads/enviar` | Manda para o CRM (até 10 por vez) |
| `POST /api/leads/excluir` | Exclui (até 50 por vez, não tem volta) |
| `GET /api/envios` | Lista os envios |
| `GET /api/envios/:id` | Um envio, com todas as tentativas |
| `POST /api/envios/:id/reenviar` | Reenvia |

As etapas são `novo`, `contatado`, `respondeu`, `fechou` e `perdido`.

Em `POST /api/buscas`, `novas` é opcional e começa como `false`. Use `true` para pular empresas que já estão na conta.
O campo `restantes` conta as empresas encontradas que ainda faltam salvar após a busca, inclusive quando o mapa usa o resultado guardado. Na demonstração, vale 0.
O campo `email` do lead traz o e-mail do mapa ou uma string vazia.

Em `GET /api/polos`, `semana` traz `inicio` e `fim` (segunda a domingo, no horário de São Paulo). A resposta inclui `oferta`, `personalizado` e `polos`.
Cada polo traz `id`, `nome`, `uf`, `cresceu` (em %), `alvos`, `semSite`, `concorrencia` e até três `ramos` com `chave`, `nome` e `quantidade`. `semSite` e `concorrencia` podem ser nulos.

## Exemplos

```bash
# procurar padarias
curl -X POST https://leadranker.pachbann.com.br/api/buscas \
  -H "Authorization: Bearer lr_SUA_CHAVE" \
  -H "Content-Type: application/json" \
  -d '{"cidade": "Sorocaba", "nicho": "padaria", "quantidade": 10}'

# só as quentes
curl "https://leadranker.pachbann.com.br/api/leads?classificacao=quente" \
  -H "Authorization: Bearer lr_SUA_CHAVE"

# mudar a etapa
curl -X PATCH https://leadranker.pachbann.com.br/api/leads/ID_DO_LEAD \
  -H "Authorization: Bearer lr_SUA_CHAVE" \
  -H "Content-Type: application/json" \
  -d '{"etapa": "contatado"}'

# mandar para o CRM
curl -X POST https://leadranker.pachbann.com.br/api/leads/enviar \
  -H "Authorization: Bearer lr_SUA_CHAVE" \
  -H "Content-Type: application/json" \
  -d '{"lead_ids": ["ID_DO_LEAD"]}'

# ver os envios que falharam
curl "https://leadranker.pachbann.com.br/api/envios?status=erro_definitivo" \
  -H "Authorization: Bearer lr_SUA_CHAVE"
```

Uma chave criada na demonstração também funciona, mas a busca devolve as empresas de exemplo.

O envio responde 202, e não 201, porque a entrega pode terminar depois, numa das novas tentativas.

## Limites

Por conta, a cada hora: 10 buscas, 60 análises e 60 envios. Passou disso, a resposta é 429 e diz a que horas libera.

## Erros

Voltam sempre no mesmo formato:

```json
{ "erro": { "codigo": "sem_webhook", "mensagem": "..." } }
```
