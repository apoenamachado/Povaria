// Telas do menu: Perfil, Sobre, Versão e Ajuda (com o Tour de
// Ritmos). (Configurações é o painel do modo offline, montado no
// index e exibido pela rota #/configuracoes.)

import { avisar } from "../../shared/avisos.js";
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
  // Perfil de usuário logado (v0.42, pedido dele): os dados dele
  // entram só como exemplo, como se ele estivesse logado. Nada de
  // autor/sobre o autor aqui — isso fica na tela Sobre. Sem número
  // de seguidores inventado: os números são do uso no app.
  const nome = perfil.nome || "Apoena Machado";
  const cidade = perfil.cidade || "Brasília";
  return `
    <section class="perfil perfil-instagram" data-perfil>
      <div class="perfil-topo">
        <span class="perfil-usuario">apoenamachado</span>
      </div>
      <div class="perfil-cabeca">
        <span class="perfil-foto-anel">
          <img class="perfil-foto" data-midia="midia/sobre/apoena.jpg"
               alt="Foto de perfil" loading="lazy">
          <span data-midia-aviso hidden></span>
        </span>
        <!-- v0.45: sem valores ao lado da foto (pedido dele). -->
      </div>
      <div class="perfil-bio">
        <strong data-perfil-nome>${esc(nome)}</strong>
        <p>Jongo, capoeira, samba de roda e cultura popular
        brasileira — se aprende tocando junto.</p>
        <p class="perfil-local">${esc(cidade)} · DF</p>
      </div>
      <form class="perfil-form" data-perfil-form>
        <h3 class="config-titulo">Editar perfil</h3>
        <label>Seu nome
          <input type="text" name="nome" value="${esc(nome)}"
                 placeholder="Como quer ser chamado?" autocomplete="name">
        </label>
        <label>Cidade
          <input type="text" name="cidade" value="${esc(cidade)}"
                 placeholder="Sua cidade" autocomplete="address-level2">
        </label>
        <button type="submit" class="botao-principal">Salvar no aparelho</button>
        <p class="meta">Perfil de exemplo, como usuário logado — fica só neste aparelho.</p>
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


// Menu superior (v0.42, pedido dele): como no Instagram, o botão
// do topo abre uma tela com a lista de menus; cada menu abre as
// opções dele (Configurações, Ajuda e Termos têm lista própria,
// e cada opção abre uma subtela só com ela).
export function renderMenu() {
  const itens = [
    ["perfil", "Perfil", "Seu perfil de usuário logado"],
    ["configuracoes", "Configurações", "Aparência, áudio, vídeo, microfone, offline e permissões"],
    ["sobre", "Sobre", "O que é o Povaria e quem faz"],
    ["versoes", "Versões", "O que mudou em cada versão"],
    ["ajuda", "Ajuda", "Como usar cada tela, com tours"],
    ["termos", "Termos de Uso", "Regras de uso e autoria do áudio exportado"],
  ].map(([slug, nome, resumo]) => `
        <li><a class="linha-instrumento" href="#/${slug}" data-menu-item="${slug}">
          <span class="linha-texto"><strong>${nome}</strong>
          <span class="meta">${resumo}</span></span>
          <span class="linha-seta" aria-hidden="true">›</span>
        </a></li>`).join("");
  return `
    <section class="menu-tela" data-menu-tela>
      <h2 class="titulo-tela">Menu</h2>
      <ul class="lista-instrumentos lista-opcoes">${itens}</ul>
    </section>`;
}

// Versão atual e últimas atualizações (item "Versão" do menu
// principal, logo após "Sobre", com tela própria desde a v0.11).
// A cada versão nova, acrescente um item NO TOPO da lista e atualize
// VERSAO_ATUAL — a tela Versão monta a lista a partir daqui.
export const VERSAO_ATUAL = "0.54-teste";
export const ATUALIZACOES = [
  {
    versao: "0.54-teste",
    itens: [
      "Detectar BPM do loop mudou de lugar: saiu do painel Ações e foi para dentro da janelinha do metrônomo (toque nas 4 bolinhas) — mede a pulsação do mix, mostra confiança e candidatos e só ajusta o seletor se você confirmar",
      "Detectar BPM de um arquivo… mudou para Configurações > Desenvolvedor > Scripts, junto das ferramentas de medição; não altera nenhum loop",
      "Ícones de Gravar vídeo e Exportar Áudio redesenhados no traço da logo: câmera com ponto de gravação e ondas de som, nota musical saindo para a bandeja",
    ],
  },
  {
    versao: "0.53-teste",
    itens: [
      "Detectar BPM no app: na janelinha do metrônomo, “Detectar BPM do loop” mede a pulsação do mix dos instrumentos da variação; em Configurações > Desenvolvedor > Scripts, “Detectar BPM de um arquivo…” mede um arquivo escolhido — mostra BPM, confiança e candidatos rivais, e só ajusta o seletor da tela se você confirmar em “Usar este BPM”; o cadastro do loop nunca é sobrescrito sozinho",
      "Bolinhas do metrônomo acompanhando o BPM de verdade em toda a faixa 40–260: a troca de andamento não espera mais você parar de tocar nos botões, o acendimento não tem mais transição borrando o tempo e cada bolinha acende no instante exato do tempo, junto do click e do início do ciclo, inclusive trocando o BPM tocando",
      "O rótulo técnico de estado do tom saiu da Tela de Ritmo: era diagnóstico de teste; o comportamento do BPM sem alterar o tom continua exatamente o mesmo, só sem o texto",
      "Gravar com o BPM alterado sem distorcer: a faixa fica guardada como você tocou (forma natural, com o BPM da gravação registrado) e é convertida uma única vez, sem mudar o tom, para alinhar ao ciclo ao tocar e exportar — antes a conversão mudava o tom da faixa para sempre. No painel de gravação, fora do BPM natural aparece o aviso com o botão para voltar ao BPM natural, que continua sendo o caminho de máxima qualidade (conversão nenhuma)",
    ],
  },
  {
    versao: "0.52-teste",
    itens: [
      "Navegação corrigida: voltar retorna à tela anterior real, sem duplicar telas nem entrar em loop; tocar numa aba inferior recomeça o caminho naquela aba e o caminho no topo mostra de onde você veio",
      "Metrônomo sincronizado de verdade: o click marca o tempo do BPM (não o ciclo dividido por 4), com o primeiro tempo junto do início de cada ciclo — na troca de BPM, na pausa/retomada, na troca de variação e no caminho nativo",
      "Gravação de áudio: não conta mais ciclos — conta 4 tempos do metrônomo e o loop entra junto com a gravação; ao parar, conta 2 tempos e encerra, com a faixa recortada e alinhada em ciclos inteiros (o que você tocou até o fim dos 2 tempos fica, e o resto do último ciclo entra em silêncio). Cancelar continua livre e o bloqueio de Play/BPM/tela durante a gravação continua",
      "BPM limitado a 40–260 em todos os caminhos: botões do mixer, Configurações, importação e valores salvos — valor guardado fora da faixa entra limitado para a borda mais próxima (clamp declarado)",
      "Instrumento que não aparece em nenhum Ritmo não é mais exibido, mesmo cadastrado: some da lista de Instrumentos, da busca, do detalhe e da Loja, e volta sozinho quando entrar num ritmo/variação; o cadastro continua guardado",
    ],
  },
  {
    versao: "0.51-teste",
    itens: [
      "Exportar Áudio com BPM alterado sem mudar o tom: o MP3 sai como se ouve no play — andamento novo, tom original, stems e suas faixas alinhados; desligando “Manter tom”, o arquivo acompanha o tom como no play",
      "As 4 bolinhas do mixer viraram metrônomo de verdade: click marcando o tempo conforme o BPM, junto do início e do fim de cada ciclo; tocar nas bolinhas abre as configurações básicas e Configurações ganha o item Metrônomo (ativo, volume e som — sons padrão gerados pelo app, porque o Android não libera a lista de sons do sistema aqui)",
      "Marca d'água do vídeo salvo com 50% de transparência",
      "Configurações > Áudio > Exportar áudio: qualidade do MP3 em 64, 128 ou 192 kbps e fade in/fade out com ativo/inativo e duração, aplicados no arquivo",
      "MP3 exportado com ID tags: título, autores, álbum POV Ritmos, BPM e comentário com os créditos do app, do autor do app e dos autores dos loops",
    ],
  },
  {
    versao: "0.50-teste",
    itens: [
      "Vídeo sem clipar: a captação do microfone do vídeo ganhou headroom, limitador rápido e teto suave de pico (0,89, cerca de -1 dBFS) — microfone e loop somados não estouram mais o áudio do arquivo; a gravação de áudio aprovada não mudou",
      "Marca d'água no vídeo salvo: “Criado com” + a logo original do app no rodapé à direita, desenhada no arquivo salvo/exportado",
      "Gravando áudio ou vídeo, Play/Stop, BPM e mudanças de tela ficam bloqueados até terminar ou cancelar — Parar e Cancelar da gravação continuam livres",
      "O marcador de ciclos virou metrônomo: 4 tempos por ciclo, um aceso por vez acompanhando o BPM, e no lugar do texto “Ciclos: 0” uma barrinha mostra o andamento do ciclo do loop",
      "Home sem o modo Lista: ficam Grid e Slide (quem estava em Lista migra para Slide); Favoritos continua com Lista, Grid e Slide",
    ],
  },
  {
    versao: "0.49-teste",
    itens: [
      "Correção do teste no aparelho: o texto de estado do tom saiu da linha do transporte e passou a ficar em linha própria abaixo do seletor de BPM, sem quebrar a tela",
      "Loop mais leve: os instrumentos são enviados ao caminho nativo uma vez só (antes eram reenviados a cada Play e a cada gravação) e já ficam prontos ao abrir a Tela de Ritmo — Play e gravação começam sem a demora",
      "Sincronia da gravação: os canais ficam prontos antes da contagem do metrônomo e o play do loop é antecipado para compensar a latência do caminho nativo, entrando junto com a gravação",
      "O caminho nativo do BPM sem alterar o tom continua o mesmo que funcionou — só ficou mais rápido e com menos atraso",
    ],
  },
  {
    versao: "0.48-teste",
    itens: [
      "BPM sem alterar o tom refeito pelo caminho nativo do Android: os instrumentos são mixados juntos, numa posição única do ciclo, e o próprio Android muda a velocidade mantendo o tom — o caminho anterior, que desalinhou o loop, foi removido",
      "Configurações > Áudio: “Manter tom ao alterar BPM” continua ligado nesta versão de teste para comparar; desligado, volta o comportamento anterior alinhado, com BPM e tom mudando juntos. Ao lado do BPM, a tela mostra se o tom está mantido pelo caminho nativo",
      "No MP3 exportado daquela versão, o tom ainda acompanhava o BPM; na gravação de vídeo, o loop volta ao caminho anterior para o áudio entrar no arquivo",
      "Tela de Ritmo: Hero com metade da altura, nome do ritmo menor e botão Ajustar Áudio oculto nesta versão",
    ],
  },
  {
    versao: "0.47-teste",
    itens: [
      "Voltar na barra de topo, antes do nome da tela, em todas as telas com navegação",
      "Tela de Ritmo: Hero com foto, nome e descrição ocupando toda a largura, sem margem; ícone do Detalhe do Ritmo (e o do modo desenvolvedor) dentro do Hero",
      "Gravar faixa nova: sem play antes — 1 ciclo de metrônomo na contagem e o loop entra exatamente junto com o início da gravação",
      "Teste: manter o tom ao alterar o BPM (Configurações > Áudio, ligado nesta versão) — mudar o andamento não deixa o som mais agudo nem mais grave; desligado, volta o comportamento anterior",
    ],
  },
  {
    versao: "0.46-teste",
    itens: [
      "Splash e Sobre: logo Povaria com fonte preta, sem sombra e fundo transparente",
      "Home e Favoritos em Lista: cards de variação sem bordas nem padding, só a borda de baixo; coração de favorito ajustado para não quebrar o design",
      "Home em Grid segue o mesmo padrão de Favoritos: card igual ao Slide, metade da largura, só o nome da variação",
      "A busca da tela de Favoritos filtra os itens na própria tela, sem cair na Home",
    ],
  },
  {
    versao: "0.45-teste",
    itens: [
      "Tela de Ritmo refeita: barra do topo com o nome da tela (Ritmo), cabeçalho Hero com a foto e o nome do ritmo, botão Play do mixer visível de novo e indicador de variações abaixo do nome da variação, sem quebrar o título",
      "Favoritos: card do Grid igual ao do Slide, metade da largura, só com o nome da variação; modo de visualização independente na Home e em Favoritos; sem espaço extra entre o topo e o primeiro elemento",
      "Listas de Ajuda, Menu, Configurações e Termos: borda somente embaixo de cada elemento e padding menor; nessas telas o topo mantém o nome da tela e o corpo traz o nome do item como título, com o caminho na barra de voltar",
      "Perfil sem os valores ao lado da foto; logo sem fundo e fonte branca na Splash e no Sobre (fonte peixe frito); coração de favorito ativo bem diferente do inativo",
      "Instrumento: ícone saiu do card do nome e foi para o bloco Sobre o Instrumento, alinhado sem quebrar o texto; Ajuda sem o ícone de perguntar sobre o app",
      "Loja filtrando Produtos e Serviços; ícone do aparelho novo, o 4 Com Instrumentos da Roda do Loop; código refatorado removendo o lixo das versões anteriores",
    ],
  },
  {
    versao: "0.44-teste",
    itens: [
      "Cabeçalho da Home só com a logo Povaria, no lugar do texto e do ícone, sem mudar o tamanho do cabeçalho — e o cabeçalho com a logo só aparece na Home",
      "Nas outras telas, o topo mostra o nome da tela atual, que saiu do corpo da tela e fica somente no topo",
      "A tela Meus Arquivos agora se chama Arquivos",
      "Listas de Ajuda, Menu, Configurações e Termos de Uso compactas, sem espaço entre os cards",
    ],
  },
  {
    versao: "0.43-teste",
    itens: [
      "Logo original do Povaria no app — o letreiro desenhado à mão, sem redesenhar — na abertura, no cabeçalho e no Sobre, com o nome POV Ritmos no título e no ícone do aparelho",
      "Set de ícones novo da interface no traço da logo: abas, menu, busca, sino, coração, tocar/pausar, gravar, compartilhar, exportar, configurações, ajuda e os demais, com acento terracota; os ícones flat dos instrumentos continuam os mesmos",
      "Layout atual mantido, sem redesign de telas",
    ],
  },
  {
    versao: "0.42-teste",
    itens: [
      "Ícones flat novos dos 20 instrumentos, aprovados em prévia — o layout atual continua o mesmo, sem redesign de telas",
      "Perfil de usuário logado: os dados entram só como exemplo, sem dados de autor nem Sobre o autor nessa tela",
      "Menu superior como no Instagram: o botão do topo abre uma tela com a lista de menus, e cada menu abre suas opções; em Configurações, Ajuda e Termos de Uso, cada opção abre uma subtela só com ela",
      "Instrumentos: a imagem ocupa todo o espaço de imagem do card, sem margem",
      "Ajuda: a opção de perguntar sobre o uso do app fica oculta e abre só ao tocar no ícone de pergunta",
      "Favoritos estrutural: favorita-se somente a Variação, nunca o ritmo; as variações favoritas ganham aba própria no lugar da aba Ritmos, listadas sem agrupar por ritmo, em Lista, Grid ou Slide; a aba inferior segue só com ícones, sem nomes",
    ],
  },
  {
    versao: "0.41-teste",
    itens: [
      "Limpeza dos exemplos: saíram do app todos os ritmos e variações de exemplo — ficaram só os áudios reais: Jongo do Tamandaré; Capoeira Regional e Angola; e Afro-brasileiros com Congo de Ouro, Nagô, Batá, Ciranda, Barravento e Aguerê. Samba de roda e coco saem até terem gravação própria",
      "Textos do app menores no geral, mantendo o tamanho na faixa de loop do mixer",
      "Configurações com visual mais claro e separado, elementos menores, no espírito das configurações do Instagram — e tópico novo Permissões: microfone, câmera, arquivos e notificações, para que serve cada uma e o estado quando o aparelho informa",
      "Tela de Ritmo: botão de gravar como botão de gravador, com o ícone universal de gravação; faixa de áudio adicionada com ícone de alto-falante; lista de áudios exportados sem imagens e mais compacta, aqui e em Meus Arquivos; tags de instrumentos do fim da tela ocultas",
      "Ajuda com campo de pergunta: você pergunta sobre o uso do app e a resposta vem da base de ajuda do próprio Povaria, funcionando offline",
      "Instrumentos em cards compactos, só com o nome do instrumento, sem descrição",
      "Sobre mais apresentável, com a apresentação do Apoena Machado como autor do app; Perfil preenchido com foto e dados dele, no desenho da tela de perfil do Instagram",
      "Notificações mais compactas, sem ocupar tanto espaço com título e resumo",
      "Splash screen ao abrir: logo, montagem com as imagens dos ritmos e o slogan do app",
    ],
  },
  {
    versao: "0.40-teste",
    itens: [
      "Novo ritmo Afro-brasileiros, com seis variações de áudio real recortadas dos trechos solo de reels do André Hosoi (@hosoi_music), provisórias até as gravações próprias e sem selo Exemplo: Congo de Ouro (110 BPM), Nagô (100 BPM, rum e gã — rumpi e lé sem solo no material), Batá (82 BPM), Ciranda (103 BPM), Barravento (ciclo de 10 voltas do rum) e Aguerê (82 BPM). Instrumentos novos no catálogo: rum, rumpi, lé, gã, bombo e caixa, com ilustrações novas",
      "Card Sobre este loop na Tela de Ritmo: ao tocar numa faixa, além do instrumento, aparece o Autor e o Tempo (BPM) do loop — o crédito de quem gravou em destaque, porque loop de mestre tem valor maior",
      "Faixa desativada/mutada fica em cor mais clara no mixer, para você ver quem está fora; reativar volta à cor normal",
      "Busca atrás da lupa: o campo não fica mais visível o tempo inteiro — a lupa no topo abre e fecha a busca da tela (Home, Ritmos, Instrumentos, Loja e Meus Arquivos)",
      "Meus Arquivos mais compacto, aproveitando melhor o espaço, e sem o texto de contagem de áudios e vídeos",
      "Termos de Uso com o tópico novo Autoria do Áudio exportado: crédito triplo (app Povaria + autor do loop + você nas suas faixas) e a regra de que publicar no SoundCloud, Spotify e afins exige loop liberado ou autorização — loop provisório de terceiro não pode ser publicado sem autorização do autor",
      "Sobre com a foto do Apoena e o Instagram @apoenamachado no resumo dele",
      "Ajuda com Configurações, explicando a latência (o atraso entre o que o aparelho toca e o que o microfone grava) e o Detectar latência; na primeira vez que você for gravar uma faixa, uma tela lembra de configurar a latência antes de usar o app, com caminho para Configurações > Áudio ou continuar mesmo assim",
    ],
  },
  {
    versao: "0.39-teste",
    itens: [
      "Nova variação Angola no ritmo Capoeira, logo depois da Regional: berimbau, atabaque, pandeiro e agogô reais a 68 BPM, recortados dos trechos solo de reel do André Hosoi (@hosoi_music) — provisório, até a gravação própria, com o crédito nos dados e sem selo Exemplo, como a Regional, porque o áudio é real",
      "O ciclo da Angola tem 2 voltas (16 tempos, cerca de 14,1 s), para a frase inteira do berimbau não se perder: a segunda volta é diferente da primeira, e os outros instrumentos repetem a volta deles",
    ],
  },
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
      "Configurações > Desenvolvedor: botão Apagar Ritmos apaga todos os dados de ritmo (ritmos, variações, loops e informações, incluindo importados e o pacote offline baixado) — Home, busca e Favoritos ficam vazios até importar um zip de ritmo, que traz só ele; Limpar Cache volta aos ritmos de fábrica. Faixas, vídeos, áudios exportados e preferências continuam",
      "Os dois botões pedem confirmação em janela por cima, explicando o que some e que não dá para desfazer, e mostram a notificação padrão ao concluir — as telas refletem na hora, sem reiniciar o app",
      "Tela de Ritmo abre com câmera e áudio preparados do zero: qualquer resíduo da visita anterior (stream de câmera/microfone, captura nativa pendurada, painel de gravação) é liberado e o áudio é retomado antes do loop — a câmera em si só abre no Gravar Vídeo, como sempre",
    ],
  },
  {
    versao: "0.29-teste",
    itens: [
      "Home e Ritmos no modo Grid simplificado: só o card retangular com a cor do ritmo ocupando o card inteiro e o nome da variação, 3 por linha, sem slide nem rolagem lateral — cada ritmo tem a sua cor, sempre a mesma, e o coração de favoritar continua pequeno sobre o card",
      "Loja com aparência nova: 3 produtos por linha, cards menores, mantendo foto, nome, valor, selo Exemplo, busca e filtro Tudo/Produtos/Serviços — tocar continua abrindo o detalhe do produto",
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
      "Nova aba Loja no rodapé: reúne quem vende e constrói instrumentos e onde aprender, com produto em card com foto e valor, busca e filtro Produtos/Serviços",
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
        <span class="sobre-marca" data-logo-sem-fundo data-fonte-logo="peixe-frito"><img data-midia="midia/marca/logo-preto.png" alt="Povaria — Memória da Cultura Popular Brasileira"><span data-midia-aviso hidden></span></span>
        <h3>POV Ritmos</h3>
        <p>A plataforma dos ritmos da cultura popular brasileira: cada
        ritmo com seu loop para tocar junto, sua história, seus mestres e
        mestras, grupos, professores e espaços culturais — no bolso e
        funcionando sem depender de sinal.</p>
        <p>O Povaria nasce de uma ideia simples: a cultura popular se
        aprende tocando junto. Por isso cada ritmo — jongo, capoeira
        e os toques afro-brasileiros, e os que ainda vêm — tem suas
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
      <div class="sobre-cartao sobre-autor" data-sobre-autor>
        <p class="sobre-autor-rotulo">Autor do app</p>
        <img class="sobre-foto" data-midia="midia/sobre/apoena.jpg"
             alt="Foto de Apoena Machado" loading="lazy">
        <span data-midia-aviso hidden></span>
        <h3 data-nome-apoena>Apoena Machado</h3>
        <p class="sobre-instagram"><a href="https://www.instagram.com/apoenamachado"
           target="_blank" rel="noopener noreferrer">@apoenamachado no Instagram</a></p>
        <p><strong>Apoena Machado é o autor do Povaria.</strong>
        Idealizador do Jongo do Cerrado, criado em Brasília em 2014,
        é cantador, arte-educador, produtor cultural e pesquisador
        da cultura popular brasileira: atua com jongo, capoeira,
        samba de roda e coco, formando novas gerações de
        brincantes — e também desenvolve sistemas há mais de
        20 anos, o que juntou a roda e a tecnologia neste app.</p>
        <p>O nome <strong>Apoena</strong> é indígena e significa
        <em>“aquele que enxerga longe”</em>.</p>
      </div>
      <p class="meta sobre-versao sobre-slogan">A cultura popular se aprende tocando junto.</p>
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
  ["favoritos", "Favoritos", "Variações favoritas e a Tela de Ritmo (loop e mixer): gravar faixa e vídeo."],
  ["meus-arquivos", "Arquivos", "Áudios exportados e vídeos gravados: ouvir, assistir, renomear, compartilhar e excluir, com busca."],
  ["instrumentos", "Instrumentos", "Cada instrumento, onde aparece, onde aprender e comprar."],
  ["loja", "Loja", "Quem vende e constrói instrumentos e onde aprender."],
  ["configuracoes", "Configurações", "Tema, áudio, metrônomo e vídeo, microfone, latência, permissões e modo offline."],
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
      <!-- v0.45: ícone e bloco de perguntar sobre o app ocultos
           (pedido dele) — sem acesso visível nesta versão. -->
      <p class="meta ajuda-intro">Como usar cada tela do Povaria, passo a passo — cada uma com seu tour.</p>
      <ul class="lista-instrumentos lista-opcoes">${itens}</ul>
    </section>`;
}

const AJUDA_RITMOS = [
  ["O ritmo", "Na Home você escolhe um ritmo (jongo, capoeira, afro-brasileiros) e entra na tela dele: no topo fica o nome do ritmo e, à direita, o ícone de detalhes (história, mestres, grupos, locais e onde aprender). É nessa tela que o loop toca para você brincar junto."],
  ["Variações do ritmo", "Um ritmo pode ter vários toques: a capoeira tem Regional e Angola; os afro-brasileiros, Congo de Ouro, Nagô, Batá, Ciranda, Barravento e Aguerê. Na tela do ritmo, trocar de variação desliza a página inteira abaixo do nome do ritmo: arraste para o lado (fora dos controles do mixer) ou use as setas nas laterais; os pontos mostram onde você está. O loop, os instrumentos e o BPM mudam sem sair da tela. No detalhe do ritmo (ícone de informações), cada variação é um card que abre com o texto completo e o botão Acessar o loop. Na Home, cada ritmo já mostra os cards das variações logo abaixo do nome: tocar numa variação cai direto na Tela de Ritmo com ela selecionada, e tocar no nome do ritmo abre o Detalhe do Ritmo. A busca também encontra pelo nome da variação. Sua faixa gravada, seu vídeo e o MP3 exportado ficam ligados à variação em que foram feitos."],
  ["Loja", "A aba Loja, no rodapé, reúne todos os cadastros de venda e construção de instrumentos e de onde aprender, de todos os instrumentos: produtos em cards menores, 3 por linha, com foto, nome e valor, busca por instrumento, loja ou professor e filtro Tudo/Produtos/Serviços. Tocando num card você abre a página de detalhes do produto ou serviço, com fotos, valor, descrição e dados — de lá dá para ir à mini loja, ao mini perfil e ao instrumento. Registros com o selo Exemplo são só para visualização, até os cadastros reais entrarem."],
  ["Os loops de cada instrumento", "Cada instrumento do ritmo é um canal do mixer, com ícone e sigla de 3 letras. Todos os canais tocam no mesmo relógio, alinhados no mesmo ciclo: nenhum instrumento entra fora do tempo, nem depois de ficar silenciado por vários ciclos."],
  ["Play e Pause", "O botão redondo de play toca o loop; tocando de novo, ele pausa e para todos os canais. Ao terminar uma gravação de vídeo ou de nova faixa — salvando, cancelando ou ao atingir o tempo limite — o loop para sozinho, e o play volta a comandar. Sair da tela do ritmo também para o loop."],
  ["Metrônomo", "Ao lado do botão Play, 4 bolinhas marcam o tempo do BPM com click, uma acesa por vez: o primeiro tempo cai junto do início de cada ciclo e soa mais agudo. Tocar nas bolinhas abre as configurações básicas (ativo, volume e som) e o botão Detectar BPM do loop; o item completo fica em Configurações > Metrônomo. Logo abaixo, uma barrinha mostra o andamento do ciclo do loop. Com o loop parado, as bolinhas ficam apagadas."],
  ["Volume de cada instrumento", "O controle deslizante de cada canal ajusta só o volume daquele instrumento, sem parar nem reiniciar o loop. Dá para deixar um tambor baixinho e outro na frente, como numa roda de verdade."],
  ["Mudo", "O botão de som ao lado do volume silencia aquele instrumento — a faixa desativada fica em cor mais clara no mixer, para você ver quem está fora. Ele continua tocando por dentro, só sem sair som: ao desmutar, volta exatamente no tempo em que estaria."],
  ["BPM (andamento)", "Os botões − e + ao lado do número de BPM deixam o loop mais lento ou mais rápido, com todos os instrumentos juntos e sem perder o alinhamento. Bom para estudar devagar e depois voltar ao andamento da roda. Ao lado do Play, o metrônomo acende um tempo do BPM por vez (o primeiro tempo junto do início de cada ciclo, acentuado), com uma barrinha abaixo mostrando o andamento do ciclo do loop. O BPM vai de 40 a 260."],
  ["Ver detalhes do instrumento", "Toque no ícone ou na sigla de um instrumento para abrir, logo abaixo, o nome, a descrição, o link Detalhes do instrumento e o card Sobre este loop, com o Autor e o Tempo (BPM) do loop — o crédito de quem gravou, porque loop de mestre tem valor maior. No detalhe você encontra o painel Sobre o Instrumento e os painéis Aprender (quem ensina) e Comprar (quem vende ou fabrica)."],
  ["Adicionar faixa de áudio", "Em Adicionar faixa de áudio o painel abre sem gravar: toque no botão Gravar, ele conta 4 tempos do metrônomo e o loop entra junto com a gravação; o botão vira Parar e, ao parar, conta 2 tempos e encerra — a faixa fica recortada e alinhada em ciclos inteiros, com o que você tocou até o fim dos 2 tempos preservado e o resto do último ciclo em silêncio. Você grava pelo microfone ouvindo o loop — no Android, pela gravação nativa do aparelho (PCM 48 kHz), com reserva automática para a gravação pelo navegador do app se a ponte nativa falhar: use fone de ouvido para não gravar o som do alto-falante junto. A gravação começa alinhada ao início do próximo ciclo, é aparada para ciclos inteiros e vira um novo canal do mixer, salvo neste aparelho. Tocando no ícone da sua faixa você pode renomear e excluir pelos ícones de lápis e lixeira, ligar ou desligar o seletor Loop (marcado, a faixa repete junto com o loop; desmarcado, toca uma vez e silencia nos ciclos seguintes, sem sair do mixer — a escolha fica guardada e viaja no zip da variação; a faixa nova nasce com o Loop desativado, a menos que Loop ativo para novas faixas esteja ligado em Configurações > Áudio) e fazer o ajuste fino em milissegundos, com o valor calculado de um ciclo ao lado (Ciclo: YY ms, acompanhando o BPM) (adiantar ou atrasar no passo do Ajuste fino de áudio das Configurações: 10, 100 ou 1000 ms) se ela soar um pouquinho fora do tempo, e tocar em Salvar para gravar o ajuste de vez no áudio da faixa. O bloco de ajuste fino vem oculto por padrão: ligue Exibir Ajuste Fino em Configurações > Áudio para ele aparecer. Nas Configurações, o Valor padrão de ajuste de áudio (campo livre, 0 ms de fábrica, editável na mão ou medido pelo botão Detectar latência) com o check Aplicar ajuste padrão faz a faixa recém-gravada já nascer com esse ajuste."],
  ["Gravar vídeo", "No painel Ações, o ícone de vídeo abre a janela de gravação por cima da tela: a câmera abre para conferir o enquadramento e, ao tocar em Gravar, há uma contagem de 1 ciclo para se preparar e a gravação começa automaticamente; ao tocar em Parar, ela aguarda o fim do ciclo atual e encerra sozinha e o áudio do vídeo mistura o loop (com volumes e mudo do mixer) e o seu microfone, gravados em trilhas separadas. O tempo limite fica em Configurações, junto da qualidade do vídeo: resolução (480p, 720p ou 1080p), espelhado da câmera frontal na prévia e na gravação e formato de compartilhamento (MP4 ou WebM; se o aparelho não gravar no formato escolhido, o app usa o outro e avisa). Ao parar, abre a etapa Ajuste o áudio de vídeo: ouça o preview e desloque o áudio do loop em relação ao vídeo, com o valor calculado de um ciclo ao lado do ajuste (Ciclo: YY ms, acompanhando o BPM; passo do Ajuste fino de vídeo: 10, 100 ou 1000 ms; com o Valor padrão de ajuste de vídeo aplicado nas Configurações — 0 ms de fábrica, editável na mão ou medido pelo botão Detectar latência — a etapa já abre nesse valor). Ao tocar Salvar, a janela fecha e o salvamento roda em segundo plano, sem bloquear o app: um aviso mostra a barra de progresso com cancelar, dá para navegar para outra tela enquanto salva, o deslocamento é aplicado na mixagem final e, ao terminar, o vídeo aparece na lista. Ao abrir a Tela de Ritmo, o app já libera qualquer resíduo de câmera, microfone e áudio da visita anterior e prepara o som do zero, para gravar de novo sem travar. Dê um nome e salve: o vídeo fica em Arquivos (aba Vídeos) e também no painel Ações da Tela de Ritmo. Tocando num vídeo ele abre em pop-up; no ícone ⋮ à direita ficam Play, Renomear, Exportar, Compartilhar e Apagar. O áudio do vídeo passa por limitador anti-clip (microfone e loop somados não clipam) e o arquivo salvo leva a marca d'água “Criado com” + a logo do app no rodapé à direita. Durante a gravação de áudio ou vídeo, Play/Stop, BPM e mudanças de tela ficam bloqueados até terminar ou cancelar."],
  ["Microfone padrão", "Nas Configurações, em Microfone padrão, você escolhe qual microfone grava a nova faixa e o vídeo: usar sempre o do aparelho nativo (padrão) ou o que estiver conectado (fone, Bluetooth, USB). O botão Detectar microfones lista o que o aparelho reconhece — havendo mais de um identificável, toque num deles para usá-lo sempre. Se o aparelho só expõe um microfone genérico, a gravação usa o padrão dele."],
  ["Painel Ações", "Na Tela de Ritmo, o painel Ações fica oculto por padrão para a tela ficar limpa: toque em Ações para abrir os ícones de Gravar vídeo e Exportar Áudio (cada um abre sua janela por cima da tela), os vídeos deste ritmo e os áudios exportados com o loop atual."],
  ["Detectar latência", "O Valor padrão de ajuste de áudio e de vídeo (Configurações) é a latência entre o som tocado e o gravado neste aparelho — varia com o hardware. O botão Detectar latência, ao lado de cada campo, mede sozinho: toca cliques pelo alto-falante e ouve pelo microfone, no mesmo caminho de captura de cada gravação (áudio pela gravação nativa quando houver, vídeo pelo microfone do vídeo), respeitando o Microfone padrão escolhido. Tire o fone de ouvido e suba o volume antes de medir: com fone conectado o microfone não ouve os cliques e nada é gravado no campo. O valor medido entra com o sinal de sempre — negativo no áudio, positivo no vídeo — e continua editável na mão, refinável depois com o ajuste fino de cada faixa/vídeo."],
  ["Exportar Áudio", "No ícone de Exportar Áudio (dentro do painel Ações) abre uma janela por cima da tela com os ciclos do loop, a explicação e o botão Salvar; o loop mixado — canais ativos, volumes, mudo, BPM atual e suas faixas gravadas — vira um arquivo MP3, com a quantidade de ciclos que você escolher, até o teto de Ciclos máximos de loop ao exportar das Configurações (padrão: 30). A exportação roda em segundo plano, sem bloquear o app, com aviso de progresso e cancelar — dá para navegar enquanto ela termina. Ao salvar, o aviso mostra o caminho do arquivo, com botão Abrir para ouvir; o MP3 vai para Downloads e também fica registrado em Arquivos, na aba Áudios, com nome, ritmo e variação. Com o BPM alterado e “Manter tom” ligado, o arquivo sai como se ouve no play, sem mudar o tom. Em Configurações > Áudio > Exportar áudio ficam a qualidade (64, 128 ou 192 kbps) e o fade in/fade out; o MP3 leva ID tags com título, autores, álbum, BPM e créditos."],
];

const AJUDA_HOME = [
  ["Novidades", "O painel no topo mostra novidades e alertas em slide: deslize com o dedo ou toque num cartão para abrir o que ele anuncia — pode levar a um ritmo, a uma tela do app ou a um site."],
  ["Buscar e favoritos", "A lupa no topo abre o campo de busca (tocando de novo, ele se esconde): a busca encontra ritmo por nome, variação (Angola, Aguerê…), território ou matriz. O coração no card de cada variação guarda aquele toque nos Favoritos — favorita-se só a variação, nunca o ritmo. As variações favoritas ficam na aba Favoritos (coração no rodapé), listadas sem agrupar por ritmo, em Lista, Grid ou Slide; tocar num favorito cai direto na Tela de Ritmo com a variação selecionada."],
  ["Ritmos e variações", "Na Home, cada ritmo aparece com os cards das suas variações logo abaixo: tocar numa variação cai direto na Tela de Ritmo (o loop) com ela selecionada, e tocar no nome do ritmo abre o Detalhe do Ritmo, com história, mestres, grupos e onde aprender."],
  ["Jeito de ver", "Na Home, grade ou slide pelos ícones — a lista de variações muda junto: grade simples (card retangular só com a cor do ritmo e o nome da variação, 3 por linha, sem deslizar — cada ritmo tem a sua cor, sempre a mesma) ou cards grandes estilo portal de streaming, imagem ocupando todo o card com título e descrição pequena, deslizáveis com pontos de posição. O padrão é Slide e fica em Configurações. Em Favoritos continuam Lista, Grid e Slide, com escolha independente. O coração de cada variação fica fixo sobre o card — pequeno e discreto na grade — sem empurrar o texto. O sino mostra notificações novas e o menu do topo abre a tela de menus, com Perfil, Configurações, Sobre, Versões, Ajuda e Termos de Uso — cada um abre suas opções, e cada opção de Configurações, Ajuda e Termos abre uma subtela só com ela."],
  ["Modo desenvolvedor e limpeza", "Tocando 5 vezes seguidas no nome Apoena Machado, na tela Sobre, o modo desenvolvedor ativa ou desativa. Com ele ativo, Configurações ganham o grupo Desenvolvedor (Tema, Importar Ritmo e Importar Variação por zip) e a Tela de Ritmo ganha Exportar Ritmo e Exportar esta variação. No mesmo grupo, Limpar Cache apaga tudo que o app criou neste aparelho — catálogo baixado, mídias em cache, faixas, vídeos e áudios exportados registrados, importados, favoritos, perfil e preferências — e o app volta como na primeira abertura, com os ritmos de fábrica; arquivos já salvos em Downloads não são apagados. Apagar Ritmos apaga só os dados de ritmo (ritmos, variações, loops e informações, incluindo importados e o pacote offline): Home, busca e Favoritos ficam vazios até importar um zip de ritmo, que traz só ele de volta; Limpar Cache é o caminho para os ritmos de fábrica. Os dois pedem confirmação e não dá para desfazer."],
];
const AJUDA_VIDEOS = [
  ["Áudios e vídeos", "Arquivos reúne, em duas abas, os áudios exportados do loop (aba Áudios) e os vídeos gravados tocando junto (aba Vídeos), salvos neste aparelho. Cada arquivo aparece em card com capa, duração, nome, ritmo, variação e data. A lupa no topo abre a busca, que encontra por nome, ritmo ou variação nas duas listas."],
  ["Opções de cada áudio", "Na lista de áudios vêm nome, ritmo e variação; no ícone ⋮ à direita: Ouvir, Renomear, Compartilhar e Excluir. Tocar no áudio também abre o tocador."],
  ["Opções de cada vídeo", "Toque num vídeo para assistir em janela pop-up, com botão Fechar. No ícone ⋮ à direita: Play, Renomear, Exportar (grava o arquivo em Downloads), Compartilhar e Apagar, com confirmação."],
  ["De onde vêm", "Áudios nascem do ícone de Exportar Áudio e vídeos do ícone de Gravar vídeo, os dois dentro do painel Ações da Tela de Ritmo, cada um abrindo sua janela por cima da tela; salvar e exportar rodam em segundo plano, com aviso de progresso. Exportações feitas antes desta versão foram direto para Downloads, sem registro no app, e não aparecem aqui."],
];
const AJUDA_INSTRUMENTOS = [
  ["A lista", "Todos os instrumentos do catálogo — a lupa no topo abre a busca para filtrar. Toque num instrumento para abrir o detalhe dele."],
  ["Detalhe do instrumento", "Sobre o Instrumento conta o que ele é; Onde aparece lista os ritmos e variações em que ele toca — tocar numa linha leva ao loop daquela variação."],
  ["Aprender e Comprar", "Quem ensina e quem vende ou fabrica, com mini perfil e mini loja ao tocar. Registros com selo Exemplo são só para visualização."],
];
const AJUDA_LOJA = [
  ["A Loja", "Reúne as lojas reais cadastradas a partir de dados públicos — Instituto Tambor, Contemporânea Musical, Busca Longe e Instrumentos Pilado, cada uma com mini página como mini site — e todos os cadastros de venda, construção e onde aprender, em cards menores, 3 por linha, com busca pela lupa do topo e filtro Tudo/Produtos/Serviços. Loja cadastrada não é parceria confirmada: preço e disponibilidade se conferem na loja."],
  ["Produto e serviço", "Tocando num card você abre a página de detalhes, com fotos, valor, descrição e dados — e de lá vai à mini página da loja ou do profissional, como mini site, e ao instrumento."],
  ["Exemplos", "Registros com o selo Exemplo e valor de exemplo são só para visualização, até os cadastros reais entrarem."],
];

const AJUDA_CONFIGURACOES = [
  ["Onde ficam", "No menu do topo, em Configurações. A lista traz Aparência, Áudio, Metrônomo, Vídeo, Microfone padrão, Offline e Permissões — tocar numa opção abre uma subtela só com ela. Tudo o que você escolhe fica guardado neste aparelho."],
  ["Aparência", "Tema Claro ou Escuro e a visualização de ritmos padrão (Grid ou Slide) com que a Home abre."],
  ["Latência: o que é", "Latência é o atraso natural entre o som que o aparelho toca e o som que o microfone grava. Cada celular tem o seu — varia com o hardware, com o microfone e com a qualidade de áudio e vídeo. Sem corrigir esse atraso, a faixa que você grava tocando junto nasce um pouquinho fora do tempo do loop, mesmo você tocando certinho. É para isso que servem o Valor padrão de ajuste e o botão Detectar latência, em Áudio e em Vídeo."],
  ["Detectar latência", "O botão Detectar latência, ao lado de cada Valor padrão de ajuste (áudio e vídeo), mede o atraso neste aparelho: o app toca cliques pelo alto-falante e ouve pelo microfone, no mesmo caminho de cada gravação — a faixa de áudio pela gravação nativa quando houver, o vídeo pelo microfone do vídeo — e grava o valor medido no campo, com o sinal de sempre: negativo no áudio, positivo no vídeo. Tire o fone de ouvido e suba o volume antes de medir: com fone conectado o microfone não ouve os cliques e nada é gravado no campo. Meça uma vez para o áudio e uma para o vídeo, e de novo só se trocar de microfone. Na primeira vez que você for gravar uma faixa, o app abre uma tela lembrando de configurar a latência antes de usar — dá para ir direto às Configurações ou continuar mesmo assim."],
  ["Valor padrão de ajuste e ajuste fino", "Com o check Aplicar ajuste padrão ligado, a faixa nova e a etapa Ajuste o áudio de vídeo já nascem com o valor do campo (0 ms de fábrica), e o ajuste fino de cada faixa/vídeo refina depois, no passo escolhido (10, 100 ou 1000 ms). O valor continua editável na mão: se o seu ouvido pedir outro número, vale o seu. "],
  ["Áudio", "Além da latência: volume de entrada do microfone na faixa gravada (o microfone nativo grava limpo mas baixo — suba até 300% se precisar, sem clipar), Loop ativo para novas faixas (a faixa nova já nasce repetindo), Exibir Ajuste Fino (mostra o bloco de ajuste fino no detalhe da faixa) e Ciclos máximos de loop ao exportar (teto do Exportar Áudio, padrão 30)."],
  ["Vídeo", "Além da latência do vídeo: volume de entrada, câmera frontal ou traseira, resolução (480p, 720p ou 1080p), espelhado da câmera frontal na prévia e na gravação, formato de compartilhamento (MP4 ou WebM) e tempo limite para cada vídeo."],
  ["Microfone padrão", "Qual microfone grava a faixa e o vídeo: usar sempre o do aparelho nativo (padrão) ou o que estiver conectado (fone, Bluetooth, USB). O botão Detectar microfones lista o que o aparelho reconhece — havendo mais de um identificável, toque num deles para usá-lo sempre. Se trocar de microfone, meça a latência de novo."],
  ["Offline", "Navegar offline baixa o catálogo e as mídias dos ritmos escolhidos para tocar sem internet; o que já está no aparelho não é baixado de novo, e dá para verificar atualização e gerenciar o download no mesmo grupo."],
];
const CONTEUDO_AJUDA = {
  home: AJUDA_HOME, favoritos: null, ritmos: null, "meus-arquivos": AJUDA_VIDEOS, "meus-videos": AJUDA_VIDEOS,
  instrumentos: AJUDA_INSTRUMENTOS, loja: AJUDA_LOJA,
  configuracoes: AJUDA_CONFIGURACOES,
};

export function renderAjudaRitmos(aba = "favoritos", topico = null) {
  if (aba === "meus-videos") aba = "meus-arquivos";
  if (aba === "ritmos") aba = "favoritos";
  const info = AJUDAS_ABAS.find(([slug]) => slug === aba) || AJUDAS_ABAS[1];
  const topicosLista = CONTEUDO_AJUDA[info[0]] || AJUDA_RITMOS;
  // Subtela (v0.42): só a opção escolhida.
  if (topico !== null && topicosLista[Number(topico)]) {
    const [titulo, texto] = topicosLista[Number(topico)];
    return `
    <section class="ajuda ajuda-topico-tela" data-ajuda-tela="${info[0]}" data-ajuda-topico="${Number(topico)}">
      <p><a class="voltar" href="#/ajuda/${info[0]}">‹ Ajuda — ${info[1]}</a></p>
      <h2 class="titulo-tela titulo-item">${esc(titulo)}</h2>
      <div class="sobre-cartao ajuda-topico"><p>${esc(texto)}</p></div>
    </section>`;
  }
  const itens = topicosLista.map(([titulo], i) => `
        <li><a class="linha-instrumento" href="#/ajuda/${info[0]}/${i}" data-ajuda-topico-item="${i}">
          <span class="linha-texto"><strong>${esc(titulo)}</strong></span>
          <span class="linha-seta" aria-hidden="true">›</span>
        </a></li>`).join("");
  return `
    <section class="ajuda ajuda-ritmos" data-ajuda-tela="${info[0]}">
      <p><a class="voltar" href="#/ajuda">‹ Ajuda</a></p>
      <h2 class="titulo-tela titulo-item">${info[1]}</h2>
      <p>Um passeio guiado por esta tela, destacando cada recurso sem ficar por cima dele:</p>
      <p><button type="button" class="botao-principal" data-tour-aba="${info[0]}">Tour ${info[1]}</button>
      <button type="button" class="botao-principal" data-tour-boas-vindas>Tour de boas-vindas</button></p>
      <ul class="lista-instrumentos lista-opcoes">${itens}</ul>
    </section>`;
}

export function renderTermos(indice = null) {
  const secoes = [
    ["1. O que é o Povaria", "O Povaria é um aplicativo de cultura popular brasileira: catálogo de ritmos e variações com loops para tocar junto, informações sobre ritmos e instrumentos, fichas de mestres, grupos, professores, espaços, lojas e artesãos, e ferramentas para gravar sua faixa e seu vídeo tocando com o loop. Ao usar o aplicativo, você concorda com estes Termos de Uso."],
    ["2. Uso do aplicativo", "Você pode usar o Povaria para estudar, brincar, ensinar e divulgar a cultura popular, respeitando estes termos e a lei. Não é permitido usar o aplicativo para fins ilícitos, tentar burlar suas proteções, ou republicar seu conteúdo como se fosse seu."],
    ["3. Suas gravações", "As faixas de áudio e os vídeos que você grava são seus e ficam salvos no seu aparelho. O Povaria não envia suas gravações para servidor algum; exportar e compartilhar são ações suas, pelos recursos do próprio aparelho. Desinstalar o aplicativo apaga as gravações guardadas nele. Ao gravar outras pessoas, peça autorização delas."],
    ["4. Autoria do Áudio exportado", "Ao misturar loops no Povaria, gravar faixas suas por cima e exportar o resultado em áudio ou vídeo, você está juntando camadas diferentes de autoria. Numa mesma gravação podem existir, ao mesmo tempo: o direito de quem compôs a música ou o toque; o direito de quem tocou ou cantou na gravação (o intérprete ou executante); e o direito de quem produziu a gravação (o produtor fonográfico). Às vezes é a mesma pessoa em mais de um papel; às vezes, são pessoas diferentes. O fato de um ritmo ser tradicional ou de cultura popular não torna livre o uso de uma gravação específica dele: aquela execução gravada continua tendo autores e titulares.\n\nUso pessoal e estudo: você pode usar os loops dentro do Povaria e exportar suas mixagens para ouvir, praticar e estudar, sem divulgar publicamente e sem fins comerciais.\n\nPublicar ou comercializar exige autorização: postar o áudio ou vídeo exportado em plataformas como SoundCloud, Spotify, YouTube ou redes sociais — mesmo de graça, mesmo sem monetizar —, vender, distribuir por uma distribuidora digital, usar em vídeo, apresentação pública, publicidade ou qualquer outro uso comercial ou público só é permitido quando (a) o loop estiver sinalizado no app como liberado para publicação, respeitadas as condições indicadas; ou (b) você tiver autorização prévia e expressa dos titulares dos direitos do loop utilizado. Essa autorização pode precisar vir de mais de uma pessoa (por exemplo, do autor da composição e de quem gravou ou produziu o loop), deve ser preferencialmente por escrito, indicando onde e como o material será usado, e você deve guardar esse comprovante, pois plataformas e distribuidoras podem pedi-lo.\n\nDar crédito não substitui a autorização. Também não liberam o uso: o loop ser curto, você ter alterado andamento, tom ou timbre, não ganhar dinheiro com a publicação ou escrever “sem intenção de infringir direitos autorais”. A Lei de Direitos Autorais (Lei nº 9.610/98) exige autorização prévia e expressa para reproduzir, adaptar e incluir uma obra em fonograma ou produção audiovisual, e cada forma de uso é independente das outras.\n\nCrédito triplo, sempre: toda publicação autorizada de áudio ou vídeo exportado do Povaria deve trazer, de forma visível na descrição, nos créditos ou nos metadados da faixa, as três informações: (1) o app Povaria; (2) o autor de cada loop utilizado, como indicado no app; e (3) você, como autor das faixas que adicionou. Exemplo: “Mixagem feita com o app Povaria. Loop de [ritmo/variação/instrumento]: [nome do autor do loop]. Faixas adicionais: [seu nome].” Se você não adicionou nenhuma faixa, não se apresente como autor dos loops; credite-se apenas pela mixagem, se for o caso. Não use o nome do autor do loop como artista participante (“feat.”) nem de forma que sugira parceria ou endosso, salvo se isso tiver sido combinado com ele.\n\nLoops provisórios e de exemplo: alguns loops do app estão marcados como provisórios, de exemplo ou de terceiro, apenas para estudo e teste dentro do Povaria. Esses loops não podem ser publicados nem comercializados sem autorização do autor e dos demais titulares, mesmo com crédito. Na dúvida sobre um loop, trate-o como não liberado para publicação.\n\nO que continua sendo de quem: usar, baixar ou exportar um loop não transfere para você nenhum direito sobre ele — o loop continua pertencendo aos seus autores e titulares, e o Povaria não concede, por estes Termos, licença de publicação ou de uso comercial sobre loops de terceiros. Você não pode vender, redistribuir ou oferecer o loop isolado, incluí-lo em pacote de samples, registrá-lo como obra sua ou reivindicá-lo em sistemas de identificação de conteúdo (como Content ID), nem declarar a plataformas e distribuidoras que detém 100% dos direitos de uma faixa que contém loop de outra pessoa. As faixas que você mesmo gravou continuam sendo suas, no que forem criação sua; mas isso não lhe dá, por si só, o direito de explorar comercialmente a mixagem que contém loops de terceiros sem a autorização prevista acima. Se a sua faixa incluir composição, letra ou gravação de outra pessoa, os direitos dessa pessoa também precisam ser respeitados.\n\nSua responsabilidade ao publicar: ao publicar ou comercializar um áudio ou vídeo exportado, você é responsável por ter as autorizações necessárias, pelos créditos e pelas declarações que fizer a plataformas e distribuidoras. Publicações sem autorização podem ser removidas pelas plataformas e gerar consequências previstas em lei e nos termos dessas plataformas.\n\nEste tópico resume, em linguagem simples, como o Povaria trata a autoria do áudio exportado. Ele não é um parecer jurídico nem substitui a leitura da Lei nº 9.610/98 ou a orientação de um profissional do Direito em caso de dúvida ou de uso comercial."],
    ["5. Conteúdo de mestres e comunidades", "Ritmos, toques, cantigas, histórias, nomes e imagens de mestres, mestras, grupos e comunidades pertencem a quem os criou e os mantém vivos. O Povaria apresenta esse conteúdo com respeito, crédito e consentimento de quem de direito, para fins de estudo e valorização. Nenhum uso comercial desse conteúdo é autorizado por estes termos sem autorização expressa dos detentores."],
    ["6. Cadastros e exemplos", "Fichas de profissionais, lojas, produtos e serviços podem ser cadastros de terceiros, responsáveis pelas informações que fornecem. Registros marcados com o selo Exemplo são fictícios, apenas para visualização, sem contato nem preço reais. Compras e contratações acontecem diretamente com o vendedor ou profissional, fora do aplicativo; o Povaria não é parte dessas relações nem responde por elas."],
    ["7. Privacidade e dados no aparelho", "Perfil, favoritos, configurações, notificações vistas, faixas e vídeos ficam guardados no seu aparelho. Permissões de microfone e câmera são pedidas só quando você escolhe gravar, e servem apenas para a gravação. O modo offline baixa o catálogo e as mídias dos ritmos escolhidos para o aparelho."],
    ["8. Disponibilidade e limitações", "O Povaria é oferecido como está, em evolução contínua: conteúdos podem ser corrigidos, acrescentados ou retirados, e funções podem mudar entre versões. Fazemos o possível para manter o aplicativo funcionando, mas não garantimos disponibilidade ininterrupta nem ausência de erros. Na medida permitida pela lei, não respondemos por perdas decorrentes do uso, como gravações apagadas ao desinstalar o aplicativo — exporte o que quiser guardar."],
    ["9. Alterações destes termos", "Estes termos podem ser atualizados para acompanhar o aplicativo e a lei. A versão vigente é a publicada nesta tela, com a data de atualização abaixo. Continuar usando o Povaria depois de uma atualização significa concordar com os novos termos."],
  ];
  // Subtela (v0.42): só a seção escolhida.
  if (indice !== null && secoes[Number(indice)]) {
    const [t, x] = secoes[Number(indice)];
    return `
    <section class="ajuda termos" data-termos data-termos-secao="${Number(indice)}">
      <p><a class="voltar" href="#/termos">‹ Termos de Uso</a></p>
      <h2 class="titulo-tela titulo-item">${esc(t)}</h2>
      <div class="sobre-cartao ajuda-topico">${x.split("\n\n").map((paragrafo) => `<p>${esc(paragrafo)}</p>`).join("")}</div>
    </section>`;
  }
  const itens = secoes.map(([t], i) => `
        <li><a class="linha-instrumento" href="#/termos/${i}" data-termos-item="${i}">
          <span class="linha-texto"><strong>${esc(t)}</strong></span>
          <span class="linha-seta" aria-hidden="true">›</span>
        </a></li>`).join("");
  return `
    <section class="ajuda termos" data-termos>
      <p class="meta termos-intro">Atualizados em dezembro de 2026, para a versão ${esc(VERSAO_ATUAL)}.</p>
      <ul class="lista-instrumentos lista-opcoes">${itens}</ul>
    </section>`;
}


// Ajuda com campo de pergunta (v0.41, pedido dele): sem chave de
// API nem serviço externo embutido, a resposta vem da base de
// ajuda do próprio app — busca por palavras nos tópicos de ajuda
// e devolve o tópico mais parecido, funcionando offline e sem
// enviar a pergunta para fora do aparelho. Não é uma IA online;
// é a ajuda do Povaria respondendo na hora.
function normalizarTextoAjuda(texto) {
  return String(texto || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
export function responderAjuda(pergunta) {
  const termos = normalizarTextoAjuda(pergunta)
    .split(/[^a-z0-9]+/).filter((t) => t.length > 2 &&
      !["como", "que", "para", "uma", "meu", "minha", "app", "povaria"].includes(t));
  if (!termos.length) return null;
  const topicos = [
    ...AJUDA_RITMOS, ...AJUDA_HOME, ...AJUDA_VIDEOS,
    ...AJUDA_INSTRUMENTOS, ...AJUDA_LOJA, ...AJUDA_CONFIGURACOES,
  ];
  let melhor = null;
  for (const [titulo, texto] of topicos) {
    const alvoTitulo = normalizarTextoAjuda(titulo);
    const alvoTexto = normalizarTextoAjuda(texto);
    let pontos = 0;
    for (const termo of termos) {
      if (alvoTitulo.includes(termo)) pontos += 3;
      if (alvoTexto.includes(termo)) pontos += 1;
    }
    if (pontos && (!melhor || pontos > melhor.pontos)) {
      melhor = { titulo, texto, pontos };
    }
  }
  return melhor;
}

export function ligarAjuda(raiz, abrirTour) {
  // v0.45: sem ícone/bloco de perguntar (oculto a pedido dele);
  // a base responderAjuda fica guardada para quando voltar.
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
    { rota: "#/", seletor: "#botao-busca", trecho: "home", titulo: "Buscar", texto: "A lupa no topo abre o campo de busca da tela: procure por nome, variação (Angola, Aguerê…), território ou matriz. Tocando de novo, o campo se esconde." },
    { rota: "#/", seletor: ".visualizacao", trecho: "home", titulo: "Jeito de ver os ritmos", texto: "Troque entre grade e slide pelos ícones: a lista de variações de cada ritmo muda junto — grade simples, card retangular só com a cor do ritmo e o nome, 3 por linha; slide estilo streaming com a imagem inteira. O padrão é Slide, em Configurações. Em Favoritos continua havendo Lista também." },
    { rota: "#/", seletor: "[data-variacao-card]", trecho: "home", titulo: "Variações do ritmo", texto: "Logo abaixo de cada ritmo ficam os cards das variações dele. Toque numa e você cai direto na Tela de Ritmo, com o loop daquela variação tocando." },
    { rota: "#/", seletor: "[data-ritmo-detalhe]", trecho: "home", titulo: "Detalhe do Ritmo", texto: "Tocando no nome do ritmo você abre o Detalhe do Ritmo: história, mestres, grupos, locais e onde aprender." },
    { rota: "#/", seletor: "[data-favoritar-variacao]", trecho: "home", titulo: "Favoritos", texto: "Toque no coração do card de uma variação para guardar aquele toque nos Favoritos — só a variação, nunca o ritmo. Eles ficam na aba Favoritos, o coração do rodapé, em Lista, Grid ou Slide." },
    { rota: "#/", seletor: "#botao-notificacoes", trecho: "home", titulo: "Notificações", texto: "O sino mostra quantas novidades ainda não foram vistas. Tocando, você lê; arraste uma para a esquerda para apagá-la, ou limpe todas." },
    { rota: "#/", seletor: "#botao-menu", trecho: "home", titulo: "Menu", texto: "Este botão abre a tela de menus, como no Instagram: Perfil, Configurações, Sobre, Versões, Ajuda e Termos de Uso — cada um abre suas opções." },
    { rota: "#/", seletor: ".abas", trecho: "home", titulo: "Barra do rodapé", texto: "As abas levam para Home, Favoritos, Arquivos, Instrumentos e Loja — quem vende e constrói instrumentos e onde aprender. Só ícones: o destacado é onde você está." },
    { rota: "#/loja", seletor: "[data-loja-pagina]", trecho: "loja", titulo: "Loja", texto: "Quem vende e constrói instrumentos — e onde aprender — reunido num lugar só, em cards menores, 3 por linha. Tocando num produto ou serviço, abre a página de detalhes com fotos e dados." },
    { rota: rotaRitmo, seletor: ".ritmo-topo", titulo: "O ritmo", texto: "Aqui fica o nome do ritmo. O ícone à direita abre os detalhes: história, mestres, grupos, locais e onde aprender.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-variacoes]", titulo: "Variações do ritmo", texto: "Um ritmo, vários toques: arraste a página para o lado ou use as setas nas laterais (Regional, Angola, Aguerê…) e o loop, os instrumentos e o BPM mudam sem sair da tela.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-player]", titulo: "O loop do ritmo", texto: "Este é o loop para tocar junto: cada instrumento é um canal do mixer, todos alinhados no mesmo ciclo.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-tocar]", titulo: "Play e Pause", texto: "Toque para o loop começar; toque de novo para pausar e parar todos os canais.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-luzes-ciclo]", titulo: "Metrônomo", texto: "As 4 luzes ao lado do Play são o metrônomo do ciclo: um tempo aceso por vez, acompanhando o BPM, e a barrinha abaixo mostra o andamento do ciclo do loop.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-nivel]", titulo: "Volume", texto: "Este controle ajusta o volume de cada instrumento, sem parar o loop.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-mudo]", titulo: "Mudo", texto: "Silencia só este instrumento. Ao desmutar, ele volta exatamente no tempo.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: ".bpm", titulo: "BPM", texto: "Deixe o andamento mais lento ou mais rápido com − e +, todos os instrumentos juntos.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-info-instrumento]", titulo: "Detalhes do instrumento", texto: "Toque no ícone ou na sigla para ver nome, descrição e o link para o detalhe do instrumento.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-adicionar-faixa]", titulo: "Adicionar faixa de áudio", texto: "O painel abre sem gravar: toque em Gravar, ele conta 1 ciclo e começa; ao parar, encerra no fim do ciclo atual. Você grava pelo microfone ouvindo o loop (use fone) e a faixa vira um novo canal, com renomear e ajuste fino.", trecho: "ritmos" },
    { rota: rotaRitmo, seletor: "[data-painel-acoes-botao]", titulo: "Painel Ações", texto: "Os ícones de Gravar vídeo e Exportar Áudio, os vídeos deste ritmo e os áudios exportados deste loop ficam aqui, ocultos por padrão: toque em Ações para abrir — cada ícone abre sua janela por cima da tela, e salvar/exportar roda em segundo plano.", trecho: "ritmos" },
    { rota: "#/meus-arquivos", seletor: ".meus-arquivos", titulo: "Arquivos", texto: "Áudios exportados e vídeos gravados com o loop ficam aqui, neste aparelho, em cards com capa e duração, em duas abas e com busca simples.", trecho: "meus-arquivos" },
    { rota: "#/meus-arquivos", seletor: "[data-arquivos-aba]", titulo: "Áudios e Vídeos", texto: "Alterne entre as abas Áudios e Vídeos; no ícone ⋮ de cada arquivo ficam ouvir ou assistir, renomear, compartilhar e excluir ou apagar.", trecho: "meus-arquivos" },
    { rota: "#/instrumentos", seletor: ".lista-instrumentos", titulo: "Instrumentos", texto: "Todos os instrumentos do catálogo. Toque num deles para ver o que é, onde aparece e onde aprender ou comprar.", trecho: "instrumentos" },
    { rota: rotaInstrumento, seletor: "[data-sobre-instrumento]", titulo: "Sobre o Instrumento", texto: "No detalhe, este painel conta o que é o instrumento. Logo abaixo, Onde aparece lista os ritmos e variações em que ele toca.", trecho: "instrumento" },
    { rota: rotaInstrumento, seletor: "[data-aprender]", titulo: "Aprender", texto: "Quem ensina este instrumento: profissionais e locais, com mini perfil ao tocar.", trecho: "instrumento" },
    { rota: rotaInstrumento, seletor: "[data-comprar]", titulo: "Comprar", texto: "Quem vende ou fabrica: lojas e artesãos, com mini loja ao tocar. Bom toque!", trecho: "instrumento" },
    { rota: "#/configuracoes/audio", seletor: "[data-detectar-latencia-audio]", titulo: "Latência", texto: "Antes de gravar tocando junto, meça a latência deste aparelho aqui: tire o fone, suba o volume e toque em Detectar latência — assim sua faixa nasce no tempo do loop.", trecho: "configuracoes" },
    { rota: "#/configuracoes/microfone", seletor: "[data-microfone-detectar]", titulo: "Microfone padrão", texto: "Escolha qual microfone grava sua faixa e seu vídeo: o do aparelho ou o que estiver conectado.", trecho: "configuracoes" },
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
  if (trecho === "favoritos") trecho = "ritmos";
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
