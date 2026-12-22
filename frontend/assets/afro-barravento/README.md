# Afro-brasileiros — variação Barravento (stems extraídos de reel)

Loops recortados do reel de **André Hosoi (@hosoi_music)**:
https://www.instagram.com/reel/DgkhaM9xfMC/
(publicado em 05/12/2026; legenda do autor: "Quantas voltas até o rum
se repetir? No Barravento, os outros tambores repetem a cada volta.
O rum, não."; loop extraído do app @ebatuque, segundo a legenda).

## O que o vídeo contém

Quatro vozes: rum, rumpi, lé e gã (7 toques do gã em 12 pulsos por
volta, como anuncia a tela). Estrutura medida no áudio (66,52 s), em
voltas exatas de 2,2167 s (12 pulsos de 0,1847 s):

| Trecho no reel | Conteúdo |
|---|---|
| 0,00–22,17 s | todos juntos, voltas 1–10 do rum — descartado |
| 22,17–44,33 s | rum solo, as 10 variações — usado |
| 44,33–48,77 s | gã solo (2 voltas) — usado |
| 48,77–53,20 s | gã + lé (2 voltas, entrada cumulativa) — usado |
| 53,20–57,63 s | gã + lé + rumpi (2 voltas, cumulativo) — usado |
| 57,63–66,50 s | todos juntos, variações 7–10 do rum — descartado |

Lé e rumpi nunca aparecem sozinhos: entram um sobre o outro. Como a
mixagem é linear e a base (gã/lé/rumpi) se repete a cada **2 voltas**
(volta A e volta B diferentes), os stems foram isolados por
subtração alinhada volta a volta:

- lé = (gã+lé) − gã, nas voltas A e B;
- rumpi = (gã+lé+rumpi) − (gã+lé), nas voltas A e B.

O ciclo do loop é a frase inteira do rum: **10 voltas**. Gã, lé e
rumpi entram com o par de voltas A+B repetido 5 vezes.

## Arquivos

- `rum.mp3` — trecho 22,17–44,33 s (frase de 10 voltas)
- `ga.mp3` — voltas 44,33–48,77 s (A+B), repetidas 5x
- `le.mp3` — subtração das voltas 48,77–53,20 s menos o gã, repetida 5x
- `rumpi.mp3` — subtração das voltas 53,20–57,63 s menos gã+lé, repetida 5x

Instrumentos fora do catálogo atual do app: **rum**, **rumpi**,
**lé** e **gã** (cadastro novo; rum/rumpi/lé são os três atabaques
do candomblé e o gã é o sino que guia).

## Tempo e ciclo

- **Volta: 2,2167 s** (12 pulsos de 0,1847 s). Em tempos pontuados
  (3 pulsos, 4 tempos por volta): **BPM 108,3**; contando a semínima
  de 2 pulsos, 162,4 BPM.
- **Ciclo do loop: 22,1667 s** (10 voltas), 1.064.000 amostras a
  48 kHz decodificadas nos quatro MP3, estéreo, 192 kbps, níveis
  originais preservados entre si.
- Verificação: deslocamento zero na grade de 2,2167 s (correlação
  0,999 entre as voltas do gã solo); a soma dos quatro stems
  correlaciona **0,995** com o trecho conjunto inicial das 10 voltas
  (resíduo de 10% em RMS, compatível com o limitador da mixagem e o
  AAC), confirmando a subtração e o par de voltas A/B da base.

## Direitos — atenção

Material de terceiro (André Hosoi; loop do app @ebatuque).
**Uso no app público depende de autorização do autor.** Por ora estes
arquivos são teste local do Apoena, provisórios até ele gravar os
dele; não publicar em loja, site ou release pública sem o ok do
André Hosoi, com crédito.
