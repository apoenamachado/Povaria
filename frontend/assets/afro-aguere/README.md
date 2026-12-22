# Afro-brasileiros — variação Aguerê (stems extraídos de reel)

Loops recortados do reel de **André Hosoi (@hosoi_music)**:
https://www.instagram.com/reel/DgVYB8EvS-0/
(publicado em 29/11/2026; legenda do autor: "O rum só repete a frase
depois de 4 compassos. No Aguerê, gã, lé e rumpi fecham o desenho em
um compasso, mas o tambor solista leva uma volta inteira, 64
semicolcheias, para dizer o que tem a dizer."; material elaborado por
André Hosoi, loop extraído do app @ebatuque, segundo a legenda).

## O que o vídeo contém

Quatro vozes: rum, rumpi, lé e gã (8 toques do gã por compasso).
Estrutura medida no áudio (58,54 s), em compassos exatos de 2,9268 s
(4 tempos a 82 BPM); a frase do rum tem 4 compassos (11,71 s, como
anuncia a tela: "quatro vozes, uma frase de 11,7 segundos"):

| Trecho no reel | Conteúdo |
|---|---|
| 0,00–11,71 s | todos juntos (frase de 4 compassos) — descartado |
| 11,71–14,63 s | gã solo (1 compasso) — usado |
| 14,63–17,56 s | gã + lé (1 compasso, entrada cumulativa) — usado |
| 17,56–23,41 s | base gã + lé + rumpi (2 compassos) — usado o 1º |
| 23,41–35,12 s | rum solo (frase de 4 compassos) — usado |
| 35,12–46,83 s | todos juntos — descartado |
| 46,83–49,76 s | rum + gã (a base sai, 1 compasso) — descartado |
| 49,76–58,54 s | todos juntos (3 compassos) — descartado |

Lé e rumpi nunca aparecem sozinhos: entram um sobre o outro. Como o
desenho da base cabe em um compasso e se repete, os stems foram
isolados por subtração alinhada compasso a compasso:

- lé = (gã+lé) − gã;
- rumpi = (base) − (gã+lé), usando o primeiro compasso da base.

O ciclo do loop é a frase inteira do rum: **4 compassos**. Gã, lé e
rumpi entram com o compasso isolado repetido 4 vezes.

## Arquivos

- `rum.mp3` — trecho 23,41–35,12 s (frase de 4 compassos)
- `ga.mp3` — compasso 11,71–14,63 s, repetido 4x
- `le.mp3` — subtração do compasso 14,63–17,56 s menos o gã, repetida 4x
- `rumpi.mp3` — subtração do compasso 17,56–20,49 s menos gã+lé, repetida 4x

Instrumentos fora do catálogo atual do app: **rum**, **rumpi**,
**lé** e **gã** (cadastro novo; rum/rumpi/lé são os três atabaques
do candomblé e o gã é o sino que guia).

## Tempo e ciclo

- **BPM: 82** (medido na grade: compasso de 2,9268 s, 4 tempos).
- **Ciclo do loop: 11,7073 s** (4 compassos, 16 tempos), 561.952
  amostras a 48 kHz decodificadas nos quatro MP3, estéreo, 192 kbps,
  níveis originais preservados entre si.
- Verificação: deslocamento zero na grade de 11,7073 s entre as
  frases conjuntas (correlação 0,97); a soma dos quatro stems
  correlaciona 0,83 com o trecho conjunto. A correlação é menor que
  a do Barravento porque aqui cada compasso da base tem microtempo
  próprio (o próprio vídeo destaca: gã a ~4 ms da grade, rum até
  33 ms), então a subtração compasso a compasso deixa um resíduo
  pequeno do gã no stem do lé, e os trechos solo/cumulativos estão
  mais altos que o conjunto (a soma em ganho unitário tem pico 1,73;
  o mixer precisa de headroom). Os stems são fiéis ao desenho de um
  compasso da base e à frase do rum, mas não reproduzem o microtempo
  compasso a compasso do conjunto.

## Direitos — atenção

Material de terceiro (André Hosoi; loop do app @ebatuque).
**Uso no app público depende de autorização do autor.** Por ora estes
arquivos são teste local do Apoena, provisórios até ele gravar os
dele; não publicar em loja, site ou release pública sem o ok do
André Hosoi, com crédito.
