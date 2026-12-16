# Aulas: API REST e webhook na prática

Cada aula constrói um pedaço de verdade do LeadRanker. O formato é sempre o mesmo:
o que vamos fazer e por quê → onde colar o código → testar → quebrar de propósito → perguntas.

Meta: terminar tudo até o começo de janeiro. São 12 aulas; fazendo umas 4 por semana, dá com folga.

| # | Aula | Você aprende | Status |
|---|---|---|---|
| 0 | [Preparar o computador](00-preparar.md) | Node, npm, editor, Postman | pronta |
| 1 | [Primeira rota: `GET /api/saude`](01-primeira-rota.md) | pedido e resposta, método, status, JSON | pronta |
| 2 | `GET /api/leads` | parâmetros na URL, 401 sem login | |
| 3 | Chave de API | cabeçalho Authorization, hash | |
| 4 | `PATCH /api/leads/:id` | validação, 400 e 404 | |
| 5 | `POST /api/leads/enviar` | 202, 409, criar recurso | |
| 6 | O CRM de teste recebendo | o lado de quem recebe o webhook | |
| 7 | Assinatura HMAC | provar quem mandou | |
| 8 | Idempotência | não duplicar lead | |
| 9 | Erros e novas tentativas | ler erro como suporte | |
| 10 | Agendador | tarefas automáticas | |
| 11 | Publicar e investigar em produção | logs, variáveis de ambiente | |
