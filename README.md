# LeadRanker

App desktop em Python para prospectar empresas locais. Você escolhe a cidade e o nicho, ele busca as empresas no OpenStreetMap, analisa o site de cada uma, dá uma nota de prioridade e monta a mensagem de abordagem para o WhatsApp.

A ideia é encontrar negócios com pouca presença digital: empresas sem site, sem Instagram ou com site fraco aparecem no topo da lista.

## Funcionalidades

- Busca de empresas por cidade e nicho (Nominatim + Overpass API)
- Nota de prioridade e classificação em quente, bom, médio ou frio
- Detecção de filiais e redes grandes, que perdem pontos
- Filtros por empresas com ou sem site, Instagram e telefone
- Análise rápida do site: HTTPS, status HTTP, tempo de resposta, título, formulário, links de WhatsApp e Instagram e pouco conteúdo
- Mensagem de abordagem montada a partir do que foi encontrado
- Abre o WhatsApp com a mensagem preenchida; o envio é sempre manual
- Exportação para Excel

## Como a nota funciona

A nota não diz se a empresa é boa ou ruim, e sim o quanto vale a pena entrar em contato. Entram na conta:

- dados de contato disponíveis
- presença digital (site e Instagram)
- sinais do site, quando existe
- qualidade dos dados cadastrados no mapa
- chance de ser filial ou rede

Uma unidade de rede grande, por exemplo, quase nunca vai contratar um site por conta própria, então cai na lista.

## Por que OpenStreetMap

A API do Google Places é paga e fazer scraping do Google Maps não é uma opção. O OpenStreetMap é gratuito e aberto. Os dados às vezes vêm incompletos, mas isso já é uma informação útil: empresa sem telefone ou site cadastrado costuma ter pouca presença digital.

## Rodando

Precisa de Python 3.10+.

```bash
python -m pip install -r requirements.txt
python main.py
```

As planilhas exportadas vão para `exports/`. O logo da interface é lido de `imagens/` e, se não existir, o app abre sem ele.

## Estrutura

```text
main.py                  interface (CustomTkinter)
src/places_api.py        busca no OpenStreetMap
src/lead_scorer.py       nota e classificação
src/site_analyzer.py     análise dos sites
src/message_builder.py   mensagem de abordagem
src/whatsapp.py          link do WhatsApp
src/excel_exporter.py    exportação para Excel
src/models.py            modelo do lead
```

## Próximos passos

- Salvar os leads em SQLite e manter o histórico de status
- Gerar um executável para Windows
- Testar a busca em mais cidades e nichos
