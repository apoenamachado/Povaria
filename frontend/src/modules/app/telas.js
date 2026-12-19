// Telas do menu: Perfil, Sobre, Versão e Ajuda (com o Tour de
// Ritmos). (Configurações é o painel do modo offline, montado no
// index e exibido pela rota #/configuracoes.)

import { avisar } from "../../shared/avisos.js";
import { icone } from "../../shared/icones.js";
import { esc } from "../../shared/util.js";
import {
  definirModoDesenvolvedor,
  modoDesenvolvedorAtivo,
} from "../desenvolvedor/desenvolvedor.js";

const CHAVE_PERFIL = "povaria:perfil";

export function lerPerfil() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_PERFIL)) || {};
  } catch {
    return {};
  }
}

export function renderPerfil() {
  const perfil = lerPerfil();
  const nome = perfil.nome || "";
  const inicial = (nome.trim()[0] || "V").toUpperCase();
  return `
    <section class="perfil">
      <h2 class="titulo-tela">Perfil</h2>
      <div class="perfil-cartao">
        <span class="perfil-avatar" data-perfil-avatar>${esc(inicial)}</span>
        <div>
          <strong data-perfil-nome>${esc(nome || "Visitante")}</strong>
          <span class="meta">Sem conta nesta fase — seu perfil fica só neste aparelho.</span>
        </div>
      </div>
      <form class="perfil-form" data-perfil-form>
        <label>Seu nome
          <input type="text" name="nome" value="${esc(nome)}"
                 placeholder="Como quer ser chamado?" autocomplete="name">
        </label>
        <label>Cidade
          <input type="text" name="cidade" value="${esc(perfil.cidade || "")}"
                 placeholder="Sua cidade" autocomplete="address-level2">
        </label>
        <button type="submit" class="botao-principal">Salvar no aparelho</button>
      </form>
    </section>`;
}

export function ligarPerfil(raiz) {
  const form = raiz.querySelector("[data-perfil-form]");
  if (!form) return;
  form.addEventListener("submit", (evento) => {
    evento.preventDefault();
    const dados = new FormData(form);
    const perfil = {
      nome: String(dados.get("nome") || "").trim(),
      cidade: String(dados.get("cidade") || "").trim(),
    };
    try {
      localStorage.setItem(CHAVE_PERFIL, JSON.stringify(perfil));
    } catch {
      // Sem armazenamento local o perfil vale só nesta abertura.
    }
    const nomeEl = raiz.querySelector("[data-perfil-nome]");
    const avatarEl = raiz.querySelector("[data-perfil-avatar]");
    if (nomeEl) nomeEl.textContent = perfil.nome || "Visitante";
    if (avatarEl) avatarEl.textContent = (perfil.nome[0] || "V").toUpperCase();
    avisar("Perfil salvo neste aparelho.", "sucesso");
  });
}


// Versão atual e últimas atualizações (item "Versão" do menu
// principal, logo após "Sobre", com tela própria desde a v0.11).
// A cada versão nova, acrescente um item NO TOPO da lista e atualize
// VERSAO_ATUAL — a tela Versão monta a lista a partir daqui.
export const VERSAO_ATUAL = "0.38-teste";
export const ATUALIZACOES = [
  {
    versao: "0.38-teste",
    itens: [
      "O ritmo Capoeira Angola passa a se chamar só Capoeira, em todas as telas e listas — o conteúdo sobre a angola continua nas informações do ritmo",
      "Selo Exemplo nas variações da Capoeira que ainda usam áudio de teste: Toque Angola, Cavalaria, Iúna e São Bento ganham o selo; a Regional segue sem selo, como o Jongo do Tamandaré, porque o áudio é real (provisório)",
    ],
  },
  {
    versao: "0.37-teste",
    itens: [
      "Imagens do jongo refeitas a partir das fotos e aplicadas: capa do ritmo e imagem de cada variação — Jongo do Tamandaré com os três tambores vistos de cima, Jongo Paulista com os tambores de tronco e Jongo Carioca refeito com as mãos simples e artísticas",
      "Selo Exemplo revisto: ficam sem selo o Jongo do Tamandaré e as variações da Capoeira (Regional, Toque Angola, Cavalaria, Iúna e São Bento); todas as demais variações — Jongo Carioca, Jongo Paulista, samba de roda e coco — ganham o selo Exemplo até a gravação própria",
      "Página de cada mestre e grupo como mini site: capa com foto quando há foto pública identificável (sem foto confiável, a capa é a ilustração do ritmo), sobre, trajetória, dados, ritmos e fonte indicada",
      "Imagens reais dos instrumentos e das lojas, extraídas dos sites das lojas cadastradas, nas mini páginas das lojas e no detalhe do instrumento correspondente, com a origem registrada",
    ],
  },
  {
    versao: "0.36-teste",
    itens: [
      "Loja com lojas reais cadastradas a partir de dados públicos: Instituto Tambor, Contemporânea Musical, Busca Longe Instrumentos (com preços conferidos no site) e Instrumentos Pilado — cada uma com mini página como mini site (capa, sobre, produtos e link para a loja), também no Comprar de cada instrumento. Não são parcerias confirmadas: preços e disponibilidade se conferem na loja",
      "A mini página do profissional que ensina também virou mini site, com capa e sobre — profissionais seguem de exemplo, marcados, até os cadastros reais",
      "Limpeza dos dados: Jongo do Tamandaré e Regional são os primeiros das listas dos seus ritmos e perderam o selo Exemplo, porque os áudios são reais (provisórios, com o crédito do André Hosoi mantido nos dados da Regional)",
      "Informações de cada ritmo completadas a partir da Wikipedia — descrição, história, território, patrimônio, mestres e grupos, com a fonte indicada no Detalhe do Ritmo",
      "Detalhe do instrumento sem o tópico Sobre o loop, que tinha entrado errado",
      "Ícone do instalador novo: opção Branco quente escolhida, em todos os tamanhos do Android com respiro de máscara segura",
    ],
  },
  {
    versao: "0.35-teste",
    itens: [
      "Tela de Ritmo: o botão Ajustar Áudio agora fica acima do texto Ajuste fino, no detalhe da faixa adicionada — e só pode ser usado uma única vez em cada faixa: depois de usar, ele desabilita, e a marca fica guardada na faixa (sobrevive a fechar e abrir e viaja no zip de exportar/importar variação)",
      "Ao tocar em Ajustar Áudio, um alerta avisa para só usar se o áudio não estiver sincronizado, com Confirmar e Cancelar — cancelar não faz nada e não consome o uso único",
      "O bloco de ajuste fino agora vem oculto por padrão no detalhe da faixa: em Configurações > Áudio, a nova opção Exibir Ajuste Fino faz o bloco aparecer como antes. O botão Ajustar Áudio continua visível mesmo com o bloco oculto",
    ],
  },
  {
    versao: "0.34-teste",
    itens: [
      "Tela de Ritmo: no detalhe do áudio adicionado, novo botão Ajustar áudio, logo depois do Zerar — aplica a correção de sincronia e já salva no áudio da faixa, sem reiniciar o loop",
      "A regra do Ajustar áudio, pela ordem das faixas adicionadas da variação: na primeira faixa, zera o ajuste fino padrão aplicado (0 ms); da segunda em diante, zera e acrescenta 1 ciclo em ms (o mesmo valor exibido em Ciclo: YY ms, no BPM atual). Depois de salvar, o ajuste pendente volta a 0, porque o deslocamento passa a morar no próprio áudio",
    ],
  },
  {
    versao: "0.33-teste",
    itens: [
      "Tela de Ritmo: no detalhe do áudio adicionado, Renomear e Excluir viraram ícones (lápis e lixeira), no mesmo padrão visual dos menus compactos — o Salvar do ajuste fino continua em texto, bem claro",
      "O seletor Loop da faixa nova agora vem desativado: a faixa recém-gravada toca uma vez só. Em Configurações > Áudio, a nova opção Loop ativo para novas faixas faz a faixa nova já nascer repetindo — sem mudar as faixas que já existem",
      "Junto ao ajuste fino, o valor calculado de um ciclo em milissegundos: Ajuste fino: X ms (Ciclo: YY ms) — no detalhe da faixa e na etapa Ajuste o áudio de vídeo, acompanhando o BPM atual",
    ],
  },
  {
    versao: "0.32-teste",
    itens: [
      "Configurações: Valor padrão de ajuste de áudio e de vídeo agora nasce em 0 ms nos dois campos — o padrão novo vale para instalação nova ou sem preferência salva; valor já gravado no aparelho (calibrado na mão ou medido pelo Detectar latência) continua valendo, sem ser sobrescrito",
      "Tela de Ritmo: a faixa de áudio adicionada ganha o seletor Loop no detalhe dela — marcado, repete junto com o loop; desmarcado, toca uma vez e silencia nos ciclos seguintes, sem sair do mixer. A escolha fica guardada na faixa e viaja no zip de exportar/importar variação",
      "Contador total de ciclos logo abaixo das bolinhas: soma 1 a cada ciclo completo; ao parar, congela no total, e o próximo Play zera e recomeça do início (mudar o BPM não zera a conta)",
      "Detalhe do instrumento: quadro Sobre o loop com, para cada loop em que ele aparece, a quantidade de ciclos do loop (1 ciclo por volta, com BPM e compasso) e o ciclo atual — tocando, parado no último ciclo ou ainda não tocou nesta abertura",
      "Menus que abrem em todas as telas mais compactos: menos espaço entre os itens e um ícone em cada item — menu principal, opções ⋮ de vídeo e áudio e menu do desenvolvedor",
    ],
  },
  {
    versao: "0.31-teste",
    itens: [
      "Configurações: botão Detectar latência ao lado de cada Valor padrão de ajuste (áudio e vídeo) — o app toca cliques pelo alto-falante, ouve pelo microfone no mesmo caminho de cada gravação, mede o atraso do aparelho e grava o valor no campo, com o sinal de sempre (áudio negativo, vídeo positivo); andamento com barra de progresso e cancelar, resultado na notificação padrão e o valor continua editável na mão",
      "Para medir, tire o fone de ouvido e suba o volume: com fone conectado o microfone não ouve os cliques — nesse caso nada é gravado no campo e a tela avisa para tentar de novo",
    ],
  },
  {
    versao: "0.30-teste",
    itens: [
      "Configurações > Desenvolvedor: botão Limpar Cache apaga tudo que o app criou neste aparelho — catálogo baixado e modo offline, mídias em cache, faixas, vídeos e áudios exportados registrados, importados, favoritos, perfil e todas as preferências — e o app volta como na primeira abertura, com os ritmos de fábrica; arquivos já salvos em Downloads não são apagados",
      "Configurações > Desenvolvedor: botão Apagar Ritmos apaga todos os dados de ritmo (ritmos, variações, loops e informações, incluindo importados e o pacote offline baixado) — Home, Ritmos, busca e Favoritos ficam vazios até importar um zip de ritmo, que traz só ele; Limpar Cache volta aos ritmos de fábrica. Faixas, vídeos, áudios exportados e preferências continuam",
      "Os dois botões pedem confirmação em janela por cima, explicando o que some e que não dá para desfazer, e mostram a notificação padrão ao concluir — as telas refletem na hora, sem reiniciar o app",
      "Tela de Ritmo abre com câmera e áudio preparados do zero: qualquer resíduo da visita anterior (stream de câmera/microfone, captura nativa pendurada, painel de gravação) é liberado e o áudio é retomado antes do loop — a câmera em si só abre no Gravar Vídeo, como sempre",
    ],
  },
  {
    versao: "0.29-teste",
    itens: [
      "Home e Ritmos no modo Grid simplificado: só o card retangular com a cor do ritmo ocupando o card inteiro e o nome da variação, 3 por linha, sem slide nem rolagem lateral — cada ritmo tem a sua cor, sempre a mesma, e o coração de favoritar continua pequeno sobre o card",
      "Loja com aparência nova: 3 produtos por linha, cards menores, mantendo foto, nome, valor, selo Exemplo, busca e filtro Tudo/Comprar/Aprender — tocar continua abrindo o detalhe do produto",
    ],
  },
  {
    versao: "0.28-teste",
    itens: [
      "Home e Ritmos no modo Lista: coração de favoritar pequeno e discreto, cabendo na linha ao lado da seta, sem empurrar o nome nem quebrar a lista",
      "Home e Ritmos no modo Grid: os cards de cada ritmo deslizam para o lado dentro da fileira dele, 3 por página igual à listagem de Favoritos — a tela não rola mais para o lado nem o design quebra",
      "Configurações > Desenvolvedor: importar Ritmo e importar Variação de Ritmo mostram o resultado também na notificação padrão do app, que some sozinha depois de um tempo — no sucesso e no erro (a caixa de resultado detalhada continua)",
    ],
  },
  {
    versao: "0.27-teste",
    itens: [
      "Home e Ritmos: a visualização em Grid ficou igual à dos Favoritos — slide com cards menores, 3 por vez, capa e nome da variação com o ritmo embaixo",
      "Coração de favoritar refeito em todas as visualizações: tamanho e posição fixos sobre o card, sem empurrar o texto nem quebrar o layout — principalmente no modo Lista, onde o card agora reserva o espaço dele",
      "Configurações > Desenvolvedor: Importar Ritmo e Importar Variação de Ritmo funcionando no aparelho — o botão abre o seletor de arquivo do Android pela ponte nativa e o zip escolhido é lido e validado, com os erros mostrados na tela como antes",
      "Tema com mais 5 paletas — Verde Cerrado, Noite do Rio, Festa Colorida, Barro Cru e Ipê Roxo, todas em Claro e Escuro — exibidas com thumbnail de cada tema em slide deslizável; tocar aplica",
      "Qualidade de vídeo nas Configurações: resolução (480p, 720p ou 1080p), espelhado ligado/desligado para a câmera frontal (prévia e gravação) e formato de compartilhamento MP4 ou WebM — se o aparelho não gravar no formato escolhido, o app usa o outro e avisa",
    ],
  },
  {
    versao: "0.26-teste",
    itens: [
      "Miniatura dos vídeos salvos ocupando o espaço inteiro da imagem, sem achatar — mesma técnica da capa dos áudios exportados, em Meus Arquivos e no painel Ações",
      "Favoritar saiu do ritmo e foi para a variação: o coração fica no card de cada toque, e a seção Favoritos da Home lista as variações favoritas em slide com cards menores, 3 por vez; favoritos antigos de ritmo foram migrados para a primeira variação do ritmo",
      "Versões sem ícone e título repetidos dentro do conteúdo — só o título da tela",
      "Modo desenvolvedor: tocar 5 vezes seguidas no nome Apoena Machado, na tela Sobre, ativa ou desativa, com aviso a cada mudança",
      "Com o modo desenvolvedor ativo, Configurações ganham o grupo Desenvolvedor: Tema (Branco e Terracota, Terra e Ouro ou Amarelo e Azul-Céu, em Claro e Escuro), Importar Ritmo e Importar Variação de Ritmo por zip, com os erros de importação mostrados na tela",
      "Com o modo desenvolvedor ativo, a Tela de Ritmo ganha menu ao lado do ícone de detalhes: Exportar Ritmo e Exportar esta variação geram um zip com JSON, informações, áudios, imagens e faixas adicionadas — o mesmo zip importa nas Configurações, atualizando pelo slug sem apagar o que não veio",
    ],
  },
  {
    versao: "0.25-teste",
    itens: [
      "Gravar faixa e vídeo: ao tocar em Gravar, conta 1 ciclo e começa automaticamente; ao tocar em Parar, aguarda o fim do ciclo atual e encerra sozinho, fechando o ciclo inteiro",
      "Gravar Vídeo e Exportar Áudio viraram dois ícones no painel Ações e abrem em janela por cima da tela — a do vídeo com câmera, contagem e ajuste, e a de exportar com ciclos do loop, explicação e botão Salvar",
      "Salvar Vídeo e Exportar Áudio rodam em segundo plano, sem bloquear o app: aviso com barra de progresso e cancelar, e dá para navegar para outra tela enquanto terminam",
      "Home e Ritmos: Grid agora é só cor, com sombra leve e só o título pequeno; Slide virou estilo portal de streaming, imagem ocupando todo o card com título e descrição pequena, quase um Hero",
      "Notificações opacas, sem transparência de marca d'água — card sólido e texto legível também nas já vistas",
      "Meus Arquivos com apresentação valorizada: capas grandes com duração e play, nome em destaque, ritmo, variação e data, contagens nas abas, mantendo busca e opções",
      "Configurações: cada grupo pode ser ocultado e exibido tocando no título; padrões novos para quem ainda não escolheu — visualização Slide, tempo limite de vídeo de 1 min e microfone sempre do aparelho",
    ],
  },
  {
    versao: "0.24-teste",
    itens: [
      "Correção da gravação de faixa e vídeo: o botão mostra Preparando no mesmo toque e um toque a mais durante a preparação ou a contagem não pula mais para a tela de salvar — parar na contagem cancela, e captura vazia ou em silêncio mostra o erro exato na tela, sem salvar áudio vazio; gravar de novo na mesma sessão conta o ciclo e grava de verdade",
      "Home e Ritmos em Grid: pequenos quadrados que cabem na tela, 4 por linha, só o título pequeno por cima da imagem, sem descrição; cada variação já pode ter imagem própria (sem ela, usa a ilustração do ritmo)",
      "Notificações: corrigido o vermelho que aparecia em todas ao excluir uma — o fundo Apagar só aparece na notificação arrastada; card mais fino e compacto, mantendo capa, título, resumo e selo Nova",
    ],
  },
  {
    versao: "0.23-teste",
    itens: [
      "Home e Ritmos com variações: cada ritmo aparece com os cards dos seus toques logo abaixo — tocar numa variação cai direto na Tela de Ritmo com ela selecionada, e tocar no nome do ritmo abre o Detalhe do Ritmo",
      "A lista de variações acompanha o modo de visualização: Lista (linhas simples), Grid (cards pequenos com ilustração, 3 por linha) ou Slide (cards grandes deslizáveis, com pontos de posição); busca, favoritos e o modo das Configurações continuam valendo nas duas telas",
      "Correção: gravar faixa e vídeo de novo na mesma sessão funciona sem trocar o microfone nem reiniciar — o microfone é liberado de verdade ao parar/cancelar e a captura tenta de novo sozinha se ele ainda estiver soltando",
    ],
  },
  {
    versao: "0.22-teste",
    itens: [
      "Configurações > Áudio: Ciclos máximos de loop ao exportar (padrão 30), e a escolha de ciclos no Exportar Áudio respeita esse teto",
      "Ganho do microfone reforçado: volume de entrada até 300% e nível da faixa mais forte depois da limpeza de chiado, sem clipar — o microfone nativo grava limpo mas baixo",
      "Valor padrão de ajuste aceita valores negativos nos campos de áudio e de vídeo",
      "Ao exportar Áudio, aviso de áudio salvo com o caminho do arquivo e botão Abrir para ouvir",
      "Meus Vídeos virou Meus Arquivos, com abas Áudios e Vídeos e busca simples: os MP3 exportados ficam registrados com nome, ritmo e variação, com Ouvir, Renomear, Compartilhar e Excluir",
      "Tela de Ritmo mais limpa: gravar vídeo, exportar áudio, vídeos do ritmo e áudios exportados deste loop ficam no painel Ações, oculto por padrão",
      "Nova variação Regional na Capoeira: berimbau, atabaque, pandeiro e agogô reais a 100 BPM, extraídos de reel de André Hosoi (@hosoi_music) — provisória, até a gravação própria",
    ],
  },
  {
    versao: "0.21-teste",
    itens: [
      "Tela de Ritmo: “Adicionar faixa de áudio” abre o painel sem gravar — botão Gravar conta 1 ciclo, vira Parar e a contagem ganha destaque",
      "Gravar vídeo mais profissional: abre mostrando a câmera, aguarda o Gravar, conta 1 ciclo, tempo em destaque e miniatura sem achatar",
      "Botões simples (Renomear, Excluir, Salvar) e ajuste fino cabendo em uma linha",
      "Configurações agrupadas por funcionalidade: Áudio e Vídeo com volume de entrada, câmera frontal/traseira e Microfone padrão",
      "Sobre maior; Versões com cada versão abrindo e fechando; Ajuda e tour para cada aba do rodapé, sem cobrir o recurso",
      "Novo menu Termos de Uso, logo após Ajuda",
    ],
  },
  {
    versao: "0.20-teste",
    itens: [
      "Slide da tela do Ritmo mais fluido: a página acompanha o dedo 1:1, um empurrão curto (flick) também troca de variação e as pontas têm resistência elástica",
      "Removido o texto de descrição logo abaixo do nome da variação na tela do Ritmo (o texto completo continua no detalhe do ritmo)",
      "Configurações mais compactas: itens menores e espaçamentos enxutos, para rolar bem menos — nenhuma opção a menos",
    ],
  },
  {
    versao: "0.19-teste",
    itens: [
      "Na tela do ritmo, trocar de variação agora desliza a página inteira abaixo do nome do ritmo, com setas nas laterais e pontos de posição — sensação de passar uma página",
      "Loja: tocar num produto ou serviço abre a página de detalhes, com fotos, valor, descrição e dados",
      "Design mais sóbrio, menos colorido: Branco e Terracota — fundo quase branco, barra clara e terracota só nos destaques (Escuro derivado da mesma família); as ilustrações continuam as mesmas",
    ],
  },
  {
    versao: "0.18-teste",
    itens: [
      "Variações em slide logo acima do card do loop: deslize ou toque para trocar de toque, com a tela do ritmo mais limpa (sem lista de variações no início nem no fim)",
      "No detalhe do ritmo, as variações viraram cards que abrem: texto completo de cada uma e botão Acessar o loop",
      "Ícone Favoritar metade do tamanho nas listas de ritmos",
      "Nova aba Loja no rodapé: reúne quem vende e constrói instrumentos e onde aprender, com produto em card com foto e valor, busca e filtro Comprar/Aprender",
      "Gravação de áudio nativa no Android (AudioRecord, PCM 48 kHz sem o caminho do WebView) para a nova faixa, com reserva automática para a gravação anterior se a ponte falhar; o vídeo continua com trilhas separadas e etapa de ajuste",
    ],
  },
  {
    versao: "0.17-teste",
    itens: [
      "Ritmo com variações dentro: a Capoeira ganha Toque Angola, Cavalaria, Iúna e São Bento; o Jongo, Tamandaré, Carioca e Paulista — seletor de variações acima do mixer troca loop, instrumentos e BPM sem sair da tela (variações novas com áudio de teste, marcadas Exemplo)",
      "Página do ritmo lista as variações; a busca da Home encontra por nome de variação (Iúna acha a Capoeira)",
      "Tela do instrumento mostra Onde aparece: os ritmos e variações em que ele toca, com toque levando ao loop da variação",
      "Faixa gravada, vídeo e MP3 exportado ficam associados à variação em que foram feitos; faixas e vídeos antigos continuam na variação padrão",
      "Menos chiado na faixa gravada: normalização conservadora (antes subia até ~12 dB e amplificava o ruído junto), canal mais limpo quando um lado está ruidoso e gate suave no fundo entre os toques",
    ],
  },
  {
    versao: "0.16-teste",
    itens: [
      "Microfone padrão nas Configurações: usar o que estiver conectado ou sempre o do aparelho nativo, com detecção dos microfones e escolha de um específico quando o aparelho expõe mais de um",
      "Mensagens de salvar, erro e deletar agora aparecem num aviso discreto acima do rodapé, fora do meio da tela",
      "Contador de ciclos ao lado do Play: 4 luzes verdes acendem uma a uma a cada tempo do ciclo e zeram no fim, como um metrônomo",
    ],
  },
  {
    versao: "0.15-teste",
    itens: [
      "Ajuste padrão nas Configurações: áudio −390 ms e vídeo 260 ms (campo livre + check “Aplicar ajuste padrão”); a faixa nova e a etapa do vídeo já nascem com o valor, refinável com o ajuste fino",
      "Ao salvar o vídeo, a janela fecha e fica só o aviso com barra de progresso e cancelar; ao terminar, o vídeo aparece na lista",
      "Nova faixa com captura ainda melhor: AudioWorklet na thread de áudio, sem engasgos da tela, PCM cru e nível com headroom",
      "Lista de notificações redesenhada: mais simples e bonita, arrastar para a esquerda continua apagando",
    ],
  },
  {
    versao: "0.14-teste",
    itens: [
      "Nova faixa com qualidade máxima: sem processamento de voz do Android, 48 kHz, estéreo e nível normalizado",
      "Ajuste fino separado em áudio e vídeo nas Configurações (10, 100 ou 1000 ms)",
      "Etapa “Ajuste o áudio de vídeo” antes de salvar: preview com o loop deslocado, aplicado na mixagem final",
      "Gravar vídeo e Exportar Áudio em bloco separado do bloco do loop",
      "Botão Compartilhar MP3 removido (Exportar Áudio já faz o mesmo)",
      "Notificações: apagar arrastando para a esquerda, sem botão de excluir",
    ],
  },
  {
    versao: "0.13-teste",
    itens: [
      "Paleta Terra e Ouro: creme, terracota, marrom, dourado e oliva, nos temas Claro e Escuro",
      "Cards com cantos bem menos arredondados",
      "Ajuste fino do vídeo agora atrasa o áudio do loop na mixagem da gravação (saiu o ajuste do vídeo já gravado)",
      "Na faixa gravada, o ajuste fino pode ser salvo de vez no áudio",
      "Exportar Áudio: o loop mixado (canais, volumes e BPM) vira um MP3",
      "Vídeos: tocar abre em pop-up com botão Fechar; menu com Exportar e Compartilhar",
    ],
  },
  {
    versao: "0.12-teste",
    itens: [
      "Tour de boas-vindas: Home, menus, rodapé, Ritmo e detalhe do instrumento (Aprender e Comprar), sem cobrir o botão destacado",
      "Ajuste fino configurável nas Configurações (1 a 5 ms, padrão 2 ms) para a nova faixa e o vídeo",
      "Sino de notificações refeito, sem quebrar a barra superior",
      "Notificações marcadas como vistas, com apagar individual e limpar todas; o contador mostra só as novas",
      "Paleta nova: bordô, laranja, creme, oliva e azul-marinho",
    ],
  },
  {
    versao: "0.11-teste",
    itens: [
      "Correção: o loop para ao terminar de gravar vídeo ou nova faixa (salvar, cancelar, limite ou sair da tela)",
      "Meus Vídeos em lista simples, com opções (Play, Renomear, Apagar) no ícone ⋮ de cada vídeo — também na tela do loop",
      "Nova faixa mais sincronizada com o loop, com ajuste fino manual em milissegundos e opção de renomear a faixa",
      "Menu de abas do rodapé só com ícones",
      "Correção do ícone de notificações quebrando a barra superior",
      "Versão virou item próprio do menu principal, logo após Sobre",
      "Novo tópico Ajuda, com ajuda da tela de Ritmos e Tour navegável (ativo na primeira abertura)",
      "Painel ocultável Sobre o Instrumento, antes de Aprender",
      "Tempo limite para vídeo nas Configurações cabendo na tela",
    ],
  },
  {
    versao: "0.10-teste",
    itens: [
      "Gravar vídeo tocando junto com o loop, a câmera abre antes e, ao tocar em Gravar, conta 1 ciclo",
      "Nova aba Meus Vídeos, com Play, Renomear e Apagar",
      "Tempo limite para vídeo nas Configurações",
      "Tópico Versão aqui no Sobre, com as últimas atualizações",
    ],
  },
  {
    versao: "0.9-teste",
    itens: ["Correção do fechamento do app ao abrir"],
  },
  {
    versao: "0.8-teste",
    itens: [
      "Loop sincronizado: instrumentos sempre alinhados, sem delay entre ciclos",
      "Gravar nova faixa pelo microfone ouvindo o loop, com nome próprio",
    ],
  },
  {
    versao: "0.7-teste",
    itens: [
      "Tema Amarelo e Azul-Céu",
      "Ilustrações novas dos ritmos, instrumentos e ícones",
    ],
  },
  {
    versao: "0.6-teste",
    itens: [
      "Painel de notícias na Home",
      "Sino de notificações na barra superior",
      "Tema Claro e Escuro nas Configurações",
    ],
  },
  {
    versao: "0.5-teste",
    itens: ["Imagens e áudio funcionando dentro do aparelho, sem internet"],
  },
  {
    versao: "0.4-teste",
    itens: [
      "Home com visualização em Lista, Grid e Slide",
      "Favoritos e busca de ritmos",
      "Painéis Aprender e Comprar no detalhe do instrumento",
    ],
  },
];

function renderVersao() {
  const lista = ATUALIZACOES.map(
    (atualizacao, i) => `
        <details class="versao-item" data-versao-item ${i === 0 ? "open" : ""}>
          <summary><strong>v${esc(atualizacao.versao)}</strong>${i === 0 ? ' <span class="selo-exemplo">atual</span>' : ""}</summary>
          <ul>${atualizacao.itens.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
        </details>`,
  ).join("");
  return `
      <div class="sobre-cartao" data-sobre-versao>
        <p>Versão atual: <strong data-versao-atual>${esc(VERSAO_ATUAL)}</strong></p>
        <p class="meta">Toque numa versão para ver ou ocultar o que mudou:</p>
        <div class="lista-versoes">${lista}</div>
      </div>`;
}

export function renderSobre() {
  return `
    <section class="sobre">
      <h2 class="titulo-tela">Sobre</h2>
      <div class="sobre-cartao">
        <span class="sobre-icone">${icone("ritmo")}</span>
        <h3>Povaria</h3>
        <p>A plataforma dos ritmos da cultura popular brasileira: cada
        ritmo com seu loop para tocar junto, sua história, seus mestres e
        mestras, grupos, professores e espaços culturais — no bolso e
        funcionando sem depender de sinal.</p>
        <p>O Povaria nasce de uma ideia simples: a cultura popular se
        aprende tocando junto. Por isso cada ritmo — jongo, capoeira
        angola, samba de roda, coco e os que ainda vêm — tem suas
        variações e toques em loop, com cada instrumento num canal do
        mixer: você ouve, silencia, abaixa, muda o andamento e entra
        com o seu toque, gravando sua faixa ou seu vídeo no tempo da
        roda.</p>
        <p>Mas ritmo não é só som: é território, memória e gente. No
        Detalhe do Ritmo e no detalhe de cada instrumento você encontra
        história, mestres e mestras, grupos, professores, espaços e
        onde aprender ou comprar o instrumento — para a brincadeira
        virar estudo, e o estudo virar encontro.</p>
        <p>Tudo funciona offline depois de baixar os ritmos, porque
        roda boa acontece em quintal, escola, terreiro e rua, nem
        sempre com sinal. Suas gravações ficam no seu aparelho, e o
        catálogo cresce com a rede de quem faz a cultura popular
        brasileira acontecer.</p>
      </div>
      <div class="sobre-cartao">
        <span class="sobre-icone">${icone("perfil")}</span>
        <h3 data-nome-apoena>Apoena Machado</h3>
        <p>Idealizador do Jongo do Cerrado, criado em Brasília em 2014.
        Cantador, arte-educador e pesquisador da cultura popular
        brasileira, atua com jongo, capoeira angola, samba de roda e
        coco, formando novas gerações de brincantes.</p>
        <p>O nome <strong>Apoena</strong> é indígena e significa
        <em>“aquele que enxerga longe”</em>.</p>
      </div>
      <p class="meta sobre-versao">Povaria — cultura popular brasileira, no bolso e sem depender de sinal.</p>
    </section>`;
}

// Modo desenvolvedor (v0.26): 5 toques seguidos no nome
// "Apoena Machado" ativam/desativam, com notificação a cada
// mudança de estado. Toque espaçado zera a contagem.
export function ligarSobre(raiz, aoMudarModoDesenvolvedor) {
  const nome = raiz?.querySelector?.("[data-nome-apoena]");
  if (!nome) return;
  let toques = 0;
  let ultimoToque = 0;
  nome.addEventListener("click", () => {
    const agora = Date.now();
    toques = agora - ultimoToque <= 2000 ? toques + 1 : 1;
    ultimoToque = agora;
    if (toques < 5) return;
    toques = 0;
    const ativo = definirModoDesenvolvedor(!modoDesenvolvedorAtivo());
    avisar(
      ativo
        ? "Modo desenvolvedor ativado. Veja o grupo Desenvolvedor nas Configurações."
        : "Modo desenvolvedor desativado.",
      "sucesso",
    );
    aoMudarModoDesenvolvedor?.(ativo);
  });
}

// ---------------------------------------------------------------------------
// Versão (item próprio do menu, logo após Sobre)
// ---------------------------------------------------------------------------

export function renderVersaoTela() {
  return `
    <section class="sobre versao-tela">
      <h2 class="titulo-tela">Versões</h2>
      ${renderVersao()}
    </section>`;
}

// ---------------------------------------------------------------------------
// Ajuda + Tour da tela de Ritmos (v0.11)
// ---------------------------------------------------------------------------

export const AJUDAS_ABAS = [
  ["home", "Home", "Novidades, busca, favoritos, ritmos com suas variações e o jeito de ver."],
  ["ritmos", "Ritmos", "Tela de Ritmo (loop e mixer), variações, gravar faixa e vídeo."],
  ["meus-arquivos", "Meus Arquivos", "Áudios exportados e vídeos gravados: ouvir, assistir, renomear, compartilhar e excluir, com busca."],
  ["instrumentos", "Instrumentos", "Cada instrumento, onde aparece, onde aprender e comprar."],
  ["loja", "Loja", "Quem vende e constrói instrumentos e onde aprender."],
];

export function renderAjuda() {
  const itens = AJUDAS_ABAS.map(([slug, nome, resumo]) => `
        <li><a class="linha-instrumento" href="#/ajuda/${slug}" data-ajuda-aba="${slug}">
          <span class="linha-texto"><strong>${nome}</strong>
          <span class="meta">${resumo}</span></span>
          <span class="linha-seta" aria-hidden="true">›</span>
        </a></li>`).join("");
  return `
    <section class="ajuda">
      <h2 class="titulo-tela">Ajuda</h2>
      <p class="meta">Como usar cada tela do Povaria, passo a passo — cada uma com seu tour.</p>
      <ul class="lista-instrumentos">${itens}</ul>
    </section>`;
}

const AJUDA_RITMOS = [
  ["O ritmo", "Na tela de Ritmos você escolhe um ritmo (jongo, capoeira angola, samba de roda, coco) e entra na tela dele: no topo fica o nome do ritmo e, à direita, o ícone de detalhes (história, mestres, grupos, locais e onde aprender). É nessa tela que o loop toca para você brincar junto."],
  ["Variações do ritmo", "Um ritmo pode ter vários toques: a capoeira tem Toque Angola, Cavalaria, Iúna e São Bento; o jongo, Tamandaré, Carioca e Paulista. Na tela do ritmo, trocar de variação desliza a página inteira abaixo do nome do ritmo: arraste para o lado (fora dos controles do mixer) ou use as setas nas laterais; os pontos mostram onde você está. O loop, os instrumentos e o BPM mudam sem sair da tela. No detalhe do ritmo (ícone de informações), cada variação é um card que abre com o texto completo e o botão Acessar o loop. Na Home e na tela de Ritmos, cada ritmo já mostra os cards das variações logo abaixo do nome: tocar numa variação cai direto na Tela de Ritmo com ela selecionada, e tocar no nome do ritmo abre o Detalhe do Ritmo. A busca também encontra pelo nome da variação. Sua faixa gravada, seu vídeo e o MP3 exportado ficam ligados à variação em que foram feitos."],
  ["Loja", "A aba Loja, no rodapé, reúne todos os cadastros de venda e construção de instrumentos e de onde aprender, de todos os instrumentos: produtos em cards menores, 3 por linha, com foto, nome e valor, busca por instrumento, loja ou professor e filtro Tudo/Comprar/Aprender. Tocando num card você abre a página de detalhes do produto ou serviço, com fotos, valor, descrição e dados — de lá dá para ir à mini loja, ao mini perfil e ao instrumento. Registros com o selo Exemplo são só para visualização, até os cadastros reais entrarem."],
  ["Os loops de cada instrumento", "Cada instrumento do ritmo é um canal do mixer, com ícone e sigla de 3 letras. Todos os canais tocam no mesmo relógio, alinhados no mesmo ciclo: nenhum instrumento entra fora do tempo, nem depois de ficar silenciado por vários ciclos."],
  ["Play e Pause", "O botão redondo de play toca o loop; tocando de novo, ele pausa e para todos os canais. Ao terminar uma gravação de vídeo ou de nova faixa — salvando, cancelando ou ao atingir o tempo limite — o loop para sozinho, e o play volta a comandar. Sair da tela do ritmo também para o loop."],
  ["Contador de ciclos", "Ao lado do botão Play, 4 luzes verdes mostram onde você está no ciclo, como um metrônomo: elas acendem uma a uma a cada tempo (o ciclo dividido em 4) e apagam ao fim do ciclo, recomeçando do primeiro tempo. Logo abaixo das bolinhas, o contador total soma 1 a cada ciclo completo: ao parar, ele congela no total, e o próximo Play zera e recomeça do início. Mudar o BPM no meio não zera a conta. Com o loop parado, as luzes ficam apagadas."],
  ["Volume de cada instrumento", "O controle deslizante de cada canal ajusta só o volume daquele instrumento, sem parar nem reiniciar o loop. Dá para deixar um tambor baixinho e outro na frente, como numa roda de verdade."],
  ["Mudo", "O botão de som ao lado do volume silencia aquele instrumento. Ele continua tocando por dentro, só sem sair som: ao desmutar, volta exatamente no tempo em que estaria."],
  ["BPM (andamento)", "Os botões − e + ao lado do número de BPM deixam o loop mais lento ou mais rápido, com todos os instrumentos juntos e sem perder o alinhamento. Bom para estudar devagar e depois voltar ao andamento da roda."],
  ["Ver detalhes do instrumento", "Toque no ícone ou na sigla de um instrumento para abrir, logo abaixo, o nome, a descrição e o link Detalhes do instrumento. No detalhe você encontra o painel Sobre o Instrumento e os painéis Aprender (quem ensina) e Comprar (quem vende ou fabrica)."],
  ["Adicionar faixa de áudio", "Em Adicionar faixa de áudio o painel abre sem gravar: toque no botão Gravar, ele conta 1 ciclo em destaque e começa automaticamente; o botão vira Parar e, ao parar, a gravação aguarda o fim do ciclo atual e encerra sozinha, fechando o ciclo inteiro. Você grava pelo microfone ouvindo o loop — no Android, pela gravação nativa do aparelho (PCM 48 kHz), com reserva automática para a gravação pelo navegador do app se a ponte nativa falhar: use fone de ouvido para não gravar o som do alto-falante junto. A gravação começa alinhada ao início do próximo ciclo, é aparada para ciclos inteiros e vira um novo canal do mixer, salvo neste aparelho. Tocando no ícone da sua faixa você pode renomear e excluir pelos ícones de lápis e lixeira, ligar ou desligar o seletor Loop (marcado, a faixa repete junto com o loop; desmarcado, toca uma vez e silencia nos ciclos seguintes, sem sair do mixer — a escolha fica guardada e viaja no zip da variação; a faixa nova nasce com o Loop desativado, a menos que Loop ativo para novas faixas esteja ligado em Configurações > Áudio) e fazer o ajuste fino em milissegundos, com o valor calculado de um ciclo ao lado (Ciclo: YY ms, acompanhando o BPM) (adiantar ou atrasar no passo do Ajuste fino de áudio das Configurações: 10, 100 ou 1000 ms) se ela soar um pouquinho fora do tempo, e tocar em Salvar para gravar o ajuste de vez no áudio da faixa. O botão Ajustar Áudio, acima do texto do ajuste fino, aplica a correção de sincronia e já salva: na primeira faixa adicionada da variação, zera o ajuste fino padrão aplicado (0 ms); da segunda faixa em diante, zera e acrescenta 1 ciclo em ms (o valor calculado de um ciclo, no BPM atual) — depois de salvar, o ajuste pendente volta a 0, porque o deslocamento passa a morar no próprio áudio, e a faixa continua tocando na posição nova sem reiniciar o loop. Ele só pode ser usado uma única vez em cada faixa (depois desabilita, e a marca viaja no zip da variação) e, ao tocar, um alerta avisa para só usar se o áudio não estiver sincronizado — cancelar não consome o uso. O bloco de ajuste fino vem oculto por padrão: ligue Exibir Ajuste Fino em Configurações > Áudio para ele aparecer; o botão Ajustar Áudio fica visível de qualquer jeito. Nas Configurações, o Valor padrão de ajuste de áudio (campo livre, 0 ms de fábrica, editável na mão ou medido pelo botão Detectar latência) com o check Aplicar ajuste padrão faz a faixa recém-gravada já nascer com esse ajuste."],
  ["Gravar vídeo", "No painel Ações, o ícone de vídeo abre a janela de gravação por cima da tela: a câmera abre para conferir o enquadramento e, ao tocar em Gravar, há uma contagem de 1 ciclo para se preparar e a gravação começa automaticamente; ao tocar em Parar, ela aguarda o fim do ciclo atual e encerra sozinha e o áudio do vídeo mistura o loop (com volumes e mudo do mixer) e o seu microfone, gravados em trilhas separadas. O tempo limite fica em Configurações, junto da qualidade do vídeo: resolução (480p, 720p ou 1080p), espelhado da câmera frontal na prévia e na gravação e formato de compartilhamento (MP4 ou WebM; se o aparelho não gravar no formato escolhido, o app usa o outro e avisa). Ao parar, abre a etapa Ajuste o áudio de vídeo: ouça o preview e desloque o áudio do loop em relação ao vídeo, com o valor calculado de um ciclo ao lado do ajuste (Ciclo: YY ms, acompanhando o BPM; passo do Ajuste fino de vídeo: 10, 100 ou 1000 ms; com o Valor padrão de ajuste de vídeo aplicado nas Configurações — 0 ms de fábrica, editável na mão ou medido pelo botão Detectar latência — a etapa já abre nesse valor). Ao tocar Salvar, a janela fecha e o salvamento roda em segundo plano, sem bloquear o app: um aviso mostra a barra de progresso com cancelar, dá para navegar para outra tela enquanto salva, o deslocamento é aplicado na mixagem final e, ao terminar, o vídeo aparece na lista. Ao abrir a Tela de Ritmo, o app já libera qualquer resíduo de câmera, microfone e áudio da visita anterior e prepara o som do zero, para gravar de novo sem travar. Dê um nome e salve: o vídeo fica em Meus Arquivos (aba Vídeos) e também no painel Ações da Tela de Ritmo. Tocando num vídeo ele abre em pop-up; no ícone ⋮ à direita ficam Play, Renomear, Exportar, Compartilhar e Apagar."],
  ["Microfone padrão", "Nas Configurações, em Microfone padrão, você escolhe qual microfone grava a nova faixa e o vídeo: usar sempre o do aparelho nativo (padrão) ou o que estiver conectado (fone, Bluetooth, USB). O botão Detectar microfones lista o que o aparelho reconhece — havendo mais de um identificável, toque num deles para usá-lo sempre. Se o aparelho só expõe um microfone genérico, a gravação usa o padrão dele."],
  ["Painel Ações", "Na Tela de Ritmo, o painel Ações fica oculto por padrão para a tela ficar limpa: toque em Ações para abrir os ícones de Gravar vídeo e Exportar Áudio (cada um abre sua janela por cima da tela), os vídeos deste ritmo e os áudios exportados com o loop atual."],
  ["Detectar latência", "O Valor padrão de ajuste de áudio e de vídeo (Configurações) é a latência entre o som tocado e o gravado neste aparelho — varia com o hardware. O botão Detectar latência, ao lado de cada campo, mede sozinho: toca cliques pelo alto-falante e ouve pelo microfone, no mesmo caminho de captura de cada gravação (áudio pela gravação nativa quando houver, vídeo pelo microfone do vídeo), respeitando o Microfone padrão escolhido. Tire o fone de ouvido e suba o volume antes de medir: com fone conectado o microfone não ouve os cliques e nada é gravado no campo. O valor medido entra com o sinal de sempre — negativo no áudio, positivo no vídeo — e continua editável na mão, refinável depois com o ajuste fino de cada faixa/vídeo."],
  ["Exportar Áudio", "No ícone de Exportar Áudio (dentro do painel Ações) abre uma janela por cima da tela com os ciclos do loop, a explicação e o botão Salvar; o loop mixado — canais ativos, volumes, mudo, BPM atual e suas faixas gravadas — vira um arquivo MP3, com a quantidade de ciclos que você escolher, até o teto de Ciclos máximos de loop ao exportar das Configurações (padrão: 30). A exportação roda em segundo plano, sem bloquear o app, com aviso de progresso e cancelar — dá para navegar enquanto ela termina. Ao salvar, o aviso mostra o caminho do arquivo, com botão Abrir para ouvir; o MP3 vai para Downloads e também fica registrado em Meus Arquivos, na aba Áudios, com nome, ritmo e variação."],
];

const AJUDA_HOME = [
  ["Novidades", "O painel no topo mostra novidades e alertas em slide: deslize com o dedo ou toque num cartão para abrir o que ele anuncia — pode levar a um ritmo, a uma tela do app ou a um site."],
  ["Buscar e favoritos", "A busca encontra ritmo por nome, variação (Iúna, Paulista…), território ou matriz. O coração no card de cada variação guarda aquele toque nos Favoritos, que aparecem no topo da Home em slide com cards menores, 3 por vez — tocar num favorito cai direto na Tela de Ritmo com a variação selecionada."],
  ["Ritmos e variações", "Na Home e na tela de Ritmos, cada ritmo aparece com os cards das suas variações logo abaixo: tocar numa variação cai direto na Tela de Ritmo (o loop) com ela selecionada, e tocar no nome do ritmo abre o Detalhe do Ritmo, com história, mestres, grupos e onde aprender."],
  ["Jeito de ver", "Lista, grade ou slide pelos ícones — a lista de variações muda junto: linhas simples, grade simples (card retangular só com a cor do ritmo e o nome da variação, 3 por linha, sem deslizar — cada ritmo tem a sua cor, sempre a mesma) ou cards grandes estilo portal de streaming, imagem ocupando todo o card com título e descrição pequena, deslizáveis com pontos de posição. O padrão é Slide e fica em Configurações e vale para Home e Ritmos. O coração de cada variação fica fixo sobre o card — pequeno e discreto na Lista e na grade — sem empurrar o texto. O sino mostra notificações novas e o menu ⋮ guarda Perfil, Configurações, Sobre, Versões, Ajuda e Termos de Uso."],
  ["Modo desenvolvedor e limpeza", "Tocando 5 vezes seguidas no nome Apoena Machado, na tela Sobre, o modo desenvolvedor ativa ou desativa. Com ele ativo, Configurações ganham o grupo Desenvolvedor (Tema, Importar Ritmo e Importar Variação por zip) e a Tela de Ritmo ganha Exportar Ritmo e Exportar esta variação. No mesmo grupo, Limpar Cache apaga tudo que o app criou neste aparelho — catálogo baixado, mídias em cache, faixas, vídeos e áudios exportados registrados, importados, favoritos, perfil e preferências — e o app volta como na primeira abertura, com os ritmos de fábrica; arquivos já salvos em Downloads não são apagados. Apagar Ritmos apaga só os dados de ritmo (ritmos, variações, loops e informações, incluindo importados e o pacote offline): Home, Ritmos, busca e Favoritos ficam vazios até importar um zip de ritmo, que traz só ele de volta; Limpar Cache é o caminho para os ritmos de fábrica. Os dois pedem confirmação e não dá para desfazer."],
];
const AJUDA_VIDEOS = [
  ["Áudios e vídeos", "Meus Arquivos reúne, em duas abas, os áudios exportados do loop (aba Áudios) e os vídeos gravados tocando junto (aba Vídeos), salvos neste aparelho. Cada arquivo aparece em card com capa, duração, nome, ritmo, variação e data. A busca simples encontra por nome, ritmo ou variação nas duas listas."],
  ["Opções de cada áudio", "Na lista de áudios vêm nome, ritmo e variação; no ícone ⋮ à direita: Ouvir, Renomear, Compartilhar e Excluir. Tocar no áudio também abre o tocador."],
  ["Opções de cada vídeo", "Toque num vídeo para assistir em janela pop-up, com botão Fechar. No ícone ⋮ à direita: Play, Renomear, Exportar (grava o arquivo em Downloads), Compartilhar e Apagar, com confirmação."],
  ["De onde vêm", "Áudios nascem do ícone de Exportar Áudio e vídeos do ícone de Gravar vídeo, os dois dentro do painel Ações da Tela de Ritmo, cada um abrindo sua janela por cima da tela; salvar e exportar rodam em segundo plano, com aviso de progresso. Exportações feitas antes desta versão foram direto para Downloads, sem registro no app, e não aparecem aqui."],
];
const AJUDA_INSTRUMENTOS = [
  ["A lista", "Todos os instrumentos do catálogo, com busca para filtrar. Toque num instrumento para abrir o detalhe dele."],
  ["Detalhe do instrumento", "Sobre o Instrumento conta o que ele é; Onde aparece lista os ritmos e variações em que ele toca — tocar numa linha leva ao loop daquela variação."],
  ["Aprender e Comprar", "Quem ensina e quem vende ou fabrica, com mini perfil e mini loja ao tocar. Registros com selo Exemplo são só para visualização."],
];
const AJUDA_LOJA = [
  ["A Loja", "Reúne as lojas reais cadastradas a partir de dados públicos — Instituto Tambor, Contemporânea Musical, Busca Longe e Instrumentos Pilado, cada uma com mini página como mini site — e todos os cadastros de venda, construção e onde aprender, em cards menores, 3 por linha, com busca e filtro Tudo/Comprar/Aprender. Loja cadastrada não é parceria confirmada: preço e disponibilidade se conferem na loja."],
  ["Produto e serviço", "Tocando num card você abre a página de detalhes, com fotos, valor, descrição e dados — e de lá vai à mini página da loja ou do profissional, como mini site, e ao instrumento."],
  ["Exemplos", "Registros com o selo Exemplo e valor de exemplo são só para visualização, até os cadastros reais entrarem."],
];
const CONTEUDO_AJUDA = {
  home: AJUDA_HOME, ritmos: null, "meus-arquivos": AJUDA_VIDEOS, "meus-videos": AJUDA_VIDEOS,
  instrumentos: AJUDA_INSTRUMENTOS, loja: AJUDA_LOJA,
};

export function renderAjudaRitmos(aba = "ritmos") {
  if (aba === "meus-videos") aba = "meus-arquivos";
  const info = AJUDAS_ABAS.find(([slug]) => slug === aba) || AJUDAS_ABAS[1];
  const topicosLista = CONTEUDO_AJUDA[info[0]] || AJUDA_RITMOS;
  const topicos = topicosLista.map(
    ([titulo, texto]) => `
      <div class="sobre-cartao ajuda-topico">
        <h3>${esc(titulo)}</h3>
        <p>${esc(texto)}</p>
      </div>`,
  ).join("");
  return `
    <section class="ajuda ajuda-ritmos" data-ajuda-tela="${info[0]}">
      <p><a class="voltar" href="#/ajuda">‹ Ajuda</a></p>
      <h2 class="titulo-tela">Ajuda — ${info[1]}</h2>
      <p>Um passeio guiado por esta tela, destacando cada recurso sem ficar por cima dele:</p>
      <p><button type="button" class="botao-principal" data-tour-aba="${info[0]}">Tour ${info[1]}</button>
      <button type="button" class="botao-principal" data-tour-boas-vindas>Tour de boas-vindas</button></p>
      ${topicos}
    </section>`;
}

export function renderTermos() {
  const secoes = [
    ["1. O que é o Povaria", "O Povaria é um aplicativo de cultura popular brasileira: catálogo de ritmos e variações com loops para tocar junto, informações sobre ritmos e instrumentos, fichas de mestres, grupos, professores, espaços, lojas e artesãos, e ferramentas para gravar sua faixa e seu vídeo tocando com o loop. Ao usar o aplicativo, você concorda com estes Termos de Uso."],
    ["2. Uso do aplicativo", "Você pode usar o Povaria para estudar, brincar, ensinar e divulgar a cultura popular, respeitando estes termos e a lei. Não é permitido usar o aplicativo para fins ilícitos, tentar burlar suas proteções, ou republicar seu conteúdo como se fosse seu."],
    ["3. Suas gravações", "As faixas de áudio e os vídeos que você grava são seus e ficam salvos no seu aparelho. O Povaria não envia suas gravações para servidor algum; exportar e compartilhar são ações suas, pelos recursos do próprio aparelho. Desinstalar o aplicativo apaga as gravações guardadas nele. Ao gravar outras pessoas, peça autorização delas."],
    ["4. Conteúdo de mestres e comunidades", "Ritmos, toques, cantigas, histórias, nomes e imagens de mestres, mestras, grupos e comunidades pertencem a quem os criou e os mantém vivos. O Povaria apresenta esse conteúdo com respeito, crédito e consentimento de quem de direito, para fins de estudo e valorização. Nenhum uso comercial desse conteúdo é autorizado por estes termos sem autorização expressa dos detentores."],
    ["5. Cadastros e exemplos", "Fichas de profissionais, lojas, produtos e serviços podem ser cadastros de terceiros, responsáveis pelas informações que fornecem. Registros marcados com o selo Exemplo são fictícios, apenas para visualização, sem contato nem preço reais. Compras e contratações acontecem diretamente com o vendedor ou profissional, fora do aplicativo; o Povaria não é parte dessas relações nem responde por elas."],
    ["6. Privacidade e dados no aparelho", "Perfil, favoritos, configurações, notificações vistas, faixas e vídeos ficam guardados no seu aparelho. Permissões de microfone e câmera são pedidas só quando você escolhe gravar, e servem apenas para a gravação. O modo offline baixa o catálogo e as mídias dos ritmos escolhidos para o aparelho."],
    ["7. Disponibilidade e limitações", "O Povaria é oferecido como está, em evolução contínua: conteúdos podem ser corrigidos, acrescentados ou retirados, e funções podem mudar entre versões. Fazemos o possível para manter o aplicativo funcionando, mas não garantimos disponibilidade ininterrupta nem ausência de erros. Na medida permitida pela lei, não respondemos por perdas decorrentes do uso, como gravações apagadas ao desinstalar o aplicativo — exporte o que quiser guardar."],
    ["8. Alterações destes termos", "Estes termos podem ser atualizados para acompanhar o aplicativo e a lei. A versão vigente é a publicada nesta tela, com a data de atualização abaixo. Continuar usando o Povaria depois de uma atualização significa concordar com os novos termos."],
  ];
  const corpo = secoes.map(([t, x]) => `
      <div class="sobre-cartao ajuda-topico"><h3>${esc(t)}</h3><p>${esc(x)}</p></div>`).join("");
  return `
    <section class="ajuda termos" data-termos>
      <h2 class="titulo-tela">Termos de Uso</h2>
      <p class="meta">Atualizados em dezembro de 2026, para a versão ${esc(VERSAO_ATUAL)}.</p>
      ${corpo}
    </section>`;
}

export function ligarAjuda(raiz, abrirTour) {
  raiz.querySelector("[data-tour-boas-vindas]")?.addEventListener("click", () => {
    abrirTour?.("completo");
  });
  raiz.querySelector("[data-tour-ritmos]")?.addEventListener("click", () => {
    abrirTour?.("ritmos");
  });
  raiz.querySelector("[data-tour-aba]")?.addEventListener("click", (e) => {
    abrirTour?.(e.currentTarget.dataset.tourAba);
  });
}

// Tour de boas-vindas (v0.12): Home -> menus -> rodapé -> Ritmo ->
// detalhe do instrumento. Cartão posicionado LONGE do alvo (acima ou
// abaixo, conforme o espaço), sem overlay opaco: a pessoa sempre vê
// o botão ou a ação de cada passo. Ativo na primeira abertura;
// concluir/pular desativa; reexecutável pela Ajuda.
const CHAVE_TOUR_BOAS_VINDAS = "povaria:tour-boas-vindas";

export function tourBoasVindasPendente() {
  try {
    return localStorage.getItem(CHAVE_TOUR_BOAS_VINDAS) !== "feito";
  } catch {
    return false;
  }
}
// Compatibilidade com o nome antigo.
export const tourRitmosPendente = tourBoasVindasPendente;

function marcarTourFeito() {
  try {
    localStorage.setItem(CHAVE_TOUR_BOAS_VINDAS, "feito");
  } catch {
    // Sem persistência o tour pode voltar na próxima abertura.
  }
}

// Posição do cartão em relação ao alvo: se o alvo está na metade de
// baixo da tela, o cartão vai para o topo; senão, para a parte de
// baixo — nunca sobre o elemento destacado.
export function posicaoCartaoTour(retanguloAlvo, alturaJanela) {
  if (!retanguloAlvo || !alturaJanela) return "baixo";
  const centro = retanguloAlvo.top + retanguloAlvo.height / 2;
  return centro > alturaJanela / 2 ? "topo" : "baixo";
}

function passosTour({ ritmoSlug, instrumentoSlug } = {}) {
  const rotaRitmo = ritmoSlug ? `#/ritmo/${encodeURIComponent(ritmoSlug)}` : null;
  const rotaInstrumento = instrumentoSlug
    ? `#/instrumento/${encodeURIComponent(instrumentoSlug)}`
    : null;
  return [
    { rota: "#/", seletor: "[data-painel-noticias]", trecho: "home", titulo: "Bem-vindo ao Povaria", texto: "Este é o painel de novidades e alertas. Deslize com o dedo ou toque num cartão para abrir o que ele anuncia." },
    { rota: "#/", seletor: ".home-busca", trecho: "home", titulo: "Buscar ritmo", texto: "Procure por nome, variação (Iúna, Paulista…), território ou matriz para achar o ritmo rapidinho." },
    { rota: "#/", seletor: ".visualizacao", trecho: "home", titulo: "Jeito de ver os ritmos", texto: "Troque entre lista, grade e slide pelos ícones: a lista de variações de cada ritmo muda junto — grade simples, card retangular só com a cor do ritmo e o nome, 3 por linha; slide estilo streaming com a imagem inteira. O padrão é Slide, em Configurações." },
    { rota: "#/", seletor: "[data-variacao-card]", trecho: "home", titulo: "Variações do ritmo", texto: "Logo abaixo de cada ritmo ficam os cards das variações dele. Toque numa e você cai direto na Tela de Ritmo, com o loop daquela variação tocando." },
    { rota: "#/", seletor: "[data-ritmo-detalhe]", trecho: "home", titulo: "Detalhe do Ritmo", texto: "Tocando no nome do ritmo você abre o Detalhe do Ritmo: história, mestres, grupos, locais e onde aprender." },
    { rota: "#/", seletor: "[data-favoritar-variacao]", trecho: "home", titulo: "Favoritos", texto: "Toque no coração do card de uma variação para guardar aquele toque nos Favoritos, que aparecem no topo da Home em slide, 3 por vez." },
    { rota: "#/", seletor: "#botao-notificacoes", trecho: "home", titulo: "Notificações", texto: "O sino mostra quantas novidades ainda não foram vistas. Tocando, você lê; arraste uma para a esquerda para apagá-la, ou limpe todas." },
    { rota: "#/", seletor: "#botao-menu", trecho: "home", titulo: "Menu", texto: "Aqui ficam Perfil, Configurações, Sobre, Versões, Ajuda e Termos de Uso — inclusive este tour, para rever quando quiser." },
    { rota: "#/", seletor: ".abas", trecho: "home", titulo: "Barra do rodapé", texto: "As abas levam para Home, Ritmos, Meus Arquivos, Instrumentos e Loja — quem vende e constrói instrumentos e onde aprender. Só ícones: o destacado é onde você está." },
    { rota: "#/loja", seletor: "[data-loja-pagina]", trecho: "loja", titulo: "Loja", texto: "Quem vende e constrói instrumentos — e onde aprender — reunido num lugar só, em cards menores, 3 por linha. Tocando num produto ou serviço, abre a página de detalhes com fotos e dados." },
    { rota: rotaRitmo, seletor: ".ritmo-topo", titulo: "O ritmo", texto: "Aqui fica o nome do ritmo. O ícone à direita abre os detalhes: história, mestres, grupos, locais e onde aprender.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-variacoes]", titulo: "Variações do ritmo", texto: "Um ritmo, vários toques: arraste a página para o lado ou use as setas nas laterais (Angola, Iúna, Paulista…) e o loop, os instrumentos e o BPM mudam sem sair da tela.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-player]", titulo: "O loop do ritmo", texto: "Este é o loop para tocar junto: cada instrumento é um canal do mixer, todos alinhados no mesmo ciclo.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-tocar]", titulo: "Play e Pause", texto: "Toque para o loop começar; toque de novo para pausar e parar todos os canais.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-luzes-ciclo]", titulo: "Contador de ciclos", texto: "As 4 luzes verdes ao lado do Play acendem uma a uma a cada tempo do ciclo, como um metrônomo, e logo abaixo o contador total soma 1 a cada ciclo completo.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-nivel]", titulo: "Volume", texto: "Este controle ajusta o volume de cada instrumento, sem parar o loop.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-mudo]", titulo: "Mudo", texto: "Silencia só este instrumento. Ao desmutar, ele volta exatamente no tempo.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: ".bpm", titulo: "BPM", texto: "Deixe o andamento mais lento ou mais rápido com − e +, todos os instrumentos juntos.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-info-instrumento]", titulo: "Detalhes do instrumento", texto: "Toque no ícone ou na sigla para ver nome, descrição e o link para o detalhe do instrumento.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-adicionar-faixa]", titulo: "Adicionar faixa de áudio", texto: "O painel abre sem gravar: toque em Gravar, ele conta 1 ciclo e começa; ao parar, encerra no fim do ciclo atual. Você grava pelo microfone ouvindo o loop (use fone) e a faixa vira um novo canal, com renomear e ajuste fino.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-painel-acoes-botao]", titulo: "Painel Ações", texto: "Os ícones de Gravar vídeo e Exportar Áudio, os vídeos deste ritmo e os áudios exportados deste loop ficam aqui, ocultos por padrão: toque em Ações para abrir — cada ícone abre sua janela por cima da tela, e salvar/exportar roda em segundo plano.", trecho: "ritmos" },
    { rota: "#/meus-arquivos", seletor: ".meus-arquivos", titulo: "Meus Arquivos", texto: "Áudios exportados e vídeos gravados com o loop ficam aqui, neste aparelho, em cards com capa e duração, em duas abas e com busca simples.", trecho: "meus-arquivos" },
    { rota: "#/meus-arquivos", seletor: "[data-arquivos-aba]", titulo: "Áudios e Vídeos", texto: "Alterne entre as abas Áudios e Vídeos; no ícone ⋮ de cada arquivo ficam ouvir ou assistir, renomear, compartilhar e excluir ou apagar.", trecho: "meus-arquivos" },
    { rota: "#/instrumentos", seletor: ".lista-instrumentos", titulo: "Instrumentos", texto: "Todos os instrumentos do catálogo. Toque num deles para ver o que é, onde aparece e onde aprender ou comprar.", trecho: "instrumentos" },
    { rota: rotaInstrumento, seletor: "[data-sobre-instrumento]", titulo: "Sobre o Instrumento", texto: "No detalhe, este painel conta o que é o instrumento. Logo abaixo, Onde aparece lista os ritmos e variações em que ele toca.", trecho: "instrumento" },
    { rota: rotaInstrumento, seletor: "[data-aprender]", titulo: "Aprender", texto: "Quem ensina este instrumento: profissionais e locais, com mini perfil ao tocar.", trecho: "instrumento" },
    { rota: rotaInstrumento, seletor: "[data-comprar]", titulo: "Comprar", texto: "Quem vende ou fabrica: lojas e artesãos, com mini loja ao tocar. Bom toque!", trecho: "instrumento" },
  ].filter((passo) => passo.rota);
}

let tourAtual = null; // {passo, elemento, passos, navegar}

export function fecharTour({ marcarFeito = true } = {}) {
  if (!tourAtual) return;
  tourAtual.elemento?.remove();
  for (const alvo of document.querySelectorAll(".tour-destaque")) {
    alvo.classList.remove("tour-destaque");
  }
  tourAtual = null;
  if (marcarFeito) marcarTourFeito();
}
export const fecharTourRitmos = fecharTour;

async function esperarElemento(seletor, tentativas = 50) {
  for (let i = 0; i < tentativas; i++) {
    const elemento = document.querySelector(seletor);
    if (elemento) return elemento;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return null;
}

export async function iniciarTour({ trecho = "completo", ritmoSlug, instrumentoSlug, navegar } = {}) {
  fecharTour({ marcarFeito: false });
  let passos = passosTour({ ritmoSlug, instrumentoSlug });
  if (trecho !== "completo") passos = passos.filter((p) => p.trecho === trecho);
  if (!passos.length) return false;
  const elemento = document.createElement("div");
  elemento.className = "tour";
  elemento.dataset.tour = trecho;
  elemento.setAttribute("role", "dialog");
  elemento.setAttribute("aria-label", "Tour de boas-vindas do Povaria");
  document.body.append(elemento);
  tourAtual = { passo: 0, elemento, passos, navegar };

  const mostrarPasso = async () => {
    if (!tourAtual) return;
    // Avança por passos cuja rota/elemento não existe nesta tela.
    while (tourAtual.passo < tourAtual.passos.length) {
      const passo = tourAtual.passos[tourAtual.passo];
      if (passo.rota && location.hash !== passo.rota && navegar) {
        await navegar(passo.rota);
      }
      if (!tourAtual) return;
      if (await esperarElemento(passo.seletor, 30)) break;
      tourAtual.passo += 1;
    }
    if (!tourAtual || tourAtual.passo >= tourAtual.passos.length) {
      fecharTour();
      return;
    }
    const passo = tourAtual.passos[tourAtual.passo];
    const alvo = document.querySelector(passo.seletor);
    for (const outro of document.querySelectorAll(".tour-destaque")) {
      outro.classList.remove("tour-destaque");
    }
    alvo.classList.add("tour-destaque");
    try {
      alvo.scrollIntoView?.({ block: "center", behavior: "smooth" });
    } catch {
      // Sem rolagem suave o destaque continua valendo.
    }
    const ultimo = tourAtual.passo === tourAtual.passos.length - 1;
    elemento.innerHTML = `
      <p class="tour-passo" data-tour-passo>Passo ${tourAtual.passo + 1} de ${tourAtual.passos.length}</p>
      <h3 data-tour-titulo>${esc(passo.titulo)}</h3>
      <p data-tour-texto>${esc(passo.texto)}</p>
      <div class="tour-acoes">
        <button type="button" data-tour-voltar ${tourAtual.passo === 0 ? "disabled" : ""}>Voltar</button>
        <button type="button" data-tour-pular>Pular tour</button>
        <button type="button" class="tour-avancar" data-tour-avancar>${ultimo ? "Concluir" : "Avançar"}</button>
      </div>`;
    // Cartão longe do alvo: espera a rolagem assentar e posiciona
    // no lado oposto — nunca por cima do recurso do passo (v0.21).
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (!tourAtual) return;
    const retangulo = alvo.getBoundingClientRect?.();
    const posicao = posicaoCartaoTour(retangulo, window.innerHeight || 0);
    elemento.dataset.posicao = posicao;
    elemento.classList.toggle("tour-topo", posicao === "topo");
    elemento.classList.toggle("tour-baixo", posicao === "baixo");
    elemento.querySelector("[data-tour-voltar]")?.addEventListener("click", async () => {
      tourAtual.passo = Math.max(0, tourAtual.passo - 1);
      await mostrarPasso();
    });
    elemento.querySelector("[data-tour-pular]")?.addEventListener("click", () => fecharTour());
    elemento.querySelector("[data-tour-avancar]")?.addEventListener("click", async () => {
      tourAtual.passo += 1;
      await mostrarPasso();
    });
  };
  await mostrarPasso();
  return Boolean(tourAtual);
}
export const iniciarTourRitmos = (opcoes) => iniciarTour({ ...opcoes, trecho: "ritmos" });
