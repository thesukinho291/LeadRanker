# Aula 0: o que foi instalado e para que serve

Já instalei tudo no seu computador. Esta aula é só para você saber o que é cada coisa e conferir se está funcionando.

## O que é cada coisa

**Node.js**
É o programa que roda JavaScript e TypeScript fora do navegador. O servidor do LeadRanker (a API) é código TypeScript, e quem roda esse código no seu computador é o Node. Junto com ele vem o **npm**, que baixa as bibliotecas que o projeto usa (React, Hono, Supabase...). A lista delas fica no `package.json`.

**Antigravity**
É o editor de código, onde você vai abrir os arquivos e colar o que eu pedir. Ele também tem um terminal embutido, onde você roda os comandos.

**Postman**
É onde você testa a API sem precisar de tela. Você monta um pedido (método, endereço, cabeçalhos, corpo), clica em Send e vê a resposta. É a ferramenta que a SprintHub usa, então vale ficar à vontade com ela.

## Conferir se está tudo certo

1. Abra o **Antigravity** → File → Open Folder → escolha `Documentos\LeadRanker`.
2. Abra o terminal dentro dele (menu Terminal → New Terminal) e rode:
   ```
   node -v
   ```
   Tem que aparecer algo como `v26.15.0`.
3. Ainda no terminal, rode os testes do projeto:
   ```
   npm test
   ```
   Tem que aparecer `Tests  86 passed` (ou um número maior). Esses testes conferem a parte que eu já fiz: a nota, a busca no mapa, a análise de site, a IA etc.
4. Rode o projeto:
   ```
   npm run dev
   ```
   Abra o endereço que aparecer (algo como `http://localhost:5173`). Por enquanto só aparece "LeadRanker", e é isso mesmo.
   Para parar, clique no terminal e aperte `Ctrl + C`.
5. Abra o **Postman** e crie a conta grátis (isso é com você, eu não crio conta no seu nome).

## Se der erro

- **`node` não é reconhecido:** feche o Antigravity e abra de novo. O Windows só enxerga programas recém-instalados em janelas abertas depois da instalação.
- **`npm test` falhou:** copie o erro e me mande. Ler o erro e me contar o que aconteceu já é treino de suporte.

## Pergunta para conferir

1. Qual é a diferença entre o Node e o npm?
2. Para que serve o Postman, se o navegador também abre endereços?
