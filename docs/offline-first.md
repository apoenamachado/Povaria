# Offline-first no App Povaria

O Povaria funciona **offline-first desde o início**: o catálogo, as páginas
dos ritmos e o player leem primeiro dos dados guardados no aparelho. A rede
serve para **atualizar**, não para navegar. Áudio e imagem baixados uma vez
não trafegam de novo.

## A ideia em três peças

1. **Consolidação (servidor):** antes de publicar, os cadastros ativos do
   admin viram um **pacote de dados versionado** — um `catalogo.json`
   único, um `manifesto.json` com versão, contagens e o SHA-256 de cada
   arquivo de mídia, as mídias organizadas em `midia/` e um `.zip` do
   pacote inteiro.
2. **Distribuição (API pública de leitura):** o cliente pergunta qual é a
   versão atual e baixa só o que mudou.
3. **Cliente (PWA):** service worker + IndexedDB + Cache Storage guardam
   app, catálogo e mídias no aparelho. O botão **Navegar offline** baixa o
   pacote e liga a navegação 100% local.

## Consolidar antes de publicar

Depois de cadastrar/alterar ritmos, loops, instrumentos e fichas no admin:

```bash
cd backend
python manage.py consolidar_dados
```

Isso gera, na pasta do pacote (`backend/pacote_dados/` por padrão,
configurável com `PACOTE_DADOS_DIR` ou `--saida`):

- `catalogo.json` — todos os cadastros ativos, com referências por slug
  (loop → ritmo, stem → loop + instrumento, fichas → ritmos) e caminhos
  relativos de mídia (`midia/...`).
- `manifesto.json` — versão do pacote, data de geração, contagens por
  tipo, tamanho total e a lista de mídias com tamanho e SHA-256 de cada
  arquivo. A versão é derivada do conteúdo: só muda quando algum cadastro
  ou mídia muda de verdade.
- `midia/` — cópia organizada dos áudios e imagens referenciados.
- `pacote.zip` — o pacote inteiro num arquivo só, para distribuir ou
  arquivar a versão publicada.

Opções úteis:

```bash
python manage.py consolidar_dados --sem-midia        # só JSON + manifesto
python manage.py consolidar_dados --ritmo jongo      # pacote parcial de um ritmo
python manage.py consolidar_dados --saida /caminho   # outra pasta de saída
```

Mídia cadastrada mas ausente no disco não quebra a consolidação: ela entra
em `midias_ausentes` no manifesto, para ser corrigida antes da publicação.

## Como o cliente atualiza (sem tráfego repetido)

Endpoints públicos de leitura (sem login):

- `GET /api/pacote/versao/` — manifesto atual: versão, data, contagens,
  tamanho total e endereços de download.
- `GET /api/pacote/catalogo.json` — o catálogo consolidado.
- `GET /api/pacote/manifesto.json` — o manifesto completo.
- `GET /api/pacote/pacote.zip` — o pacote inteiro.
- `GET /api/pacote/midia/<caminho>` — um arquivo de mídia do pacote.

Na atualização, o cliente compara o manifesto novo com o guardado:

- Se a **versão é a mesma**, nada é baixado.
- Se mudou, baixa o `catalogo.json` novo e **só as mídias cujo SHA-256
  mudou ou que ainda não estão no aparelho**. Áudio e imagem iguais aos já
  baixados nunca trafegam de novo — é isso que evita o tráfego repetido.
- Mídias que saíram do pacote são removidas do aparelho.

## O botão "Navegar offline"

Na tela principal do PWA, o botão **Navegar offline**:

- **Ao ativar:** baixa o pacote consolidado (catálogo + mídias), mostrando
  progresso e tamanho baixado. A partir daí, catálogo, página do ritmo e
  player funcionam sem internet, com o selo **Offline** visível e a data
  dos dados ("dados de 15/12/2026").
- **Ao desativar:** volta ao modo online, **sem apagar** o que já foi
  baixado — reativar depois não baixa tudo de novo, só o que mudou.
- O estado (ligado/desligado, versão e data dos dados, tamanho guardado)
  persiste entre aberturas do app.

Mesmo sem apertar o botão, o service worker já guarda o app e o que foi
visitado (cache-first); o botão garante o pacote completo de uma vez,
antes de sair de casa, da escola ou da roda — pensado para territórios e
salas de aula com internet fraca ou nenhuma.

## Publicar uma nova versão dos dados

1. Cadastre/ajuste no admin (ritmos, loops, stems, fichas, mídias).
2. Rode `python manage.py consolidar_dados`.
3. Confira o resumo: versão nova, contagens, tamanho e `midias_ausentes`.
4. Publique o backend com a pasta do pacote atualizada (ou sirva o
   `pacote.zip` no armazenamento de objetos/CDN).
5. Os clientes percebem a versão nova na próxima verificação e baixam só
   a diferença.

## Princípios

- **Leitura local primeiro:** nenhuma tela espera a rede para mostrar o
  que já está no aparelho.
- **Mídia é o tráfego caro:** áudio e imagem são endereçados por hash
  (SHA-256) e baixados uma única vez por versão do arquivo.
- **Pacote é a unidade de publicação:** o que o usuário tem offline é
  exatamente uma versão consolidada e conferível, não um monte de
  respostas soltas de API.
- **Interface minimalista continua:** o botão offline e o selo de estado
  são os únicos elementos novos; Aprender/Comprar seguem só dentro do
  detalhe do instrumento.
