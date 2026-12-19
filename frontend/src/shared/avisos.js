// Sistema central de avisos (v0.16, pedido dele): mensagens de
// salvar, erro, deletar e afins saem do meio da tela e viram um
// aviso discreto (toast) na parte inferior, acima da barra de
// abas — fila de mensagens, some sozinho, toque fecha. Tipos:
// sucesso, erro e info, no visual da paleta Terra e Ouro.
// Confirmações que exigem decisão (apagar com confirmação,
// descartar) NÃO passam por aqui: continuam como diálogo.
//
// Aviso de progresso (v0.25): salvar vídeo e exportar áudio rodam
// em background, sem bloquear o app — o aviso fica visível com
// barra de progresso e botão Cancelar enquanto a tarefa roda (a
// pessoa pode navegar para outra tela), e vira aviso de sucesso
// (com ação, ex.: Abrir) ou de erro/cancelamento ao terminar.

const MAX_VISIVEIS = 3;
const filaAvisos = [];
let caixaAvisos = null;

function garantirCaixaAvisos() {
  if (caixaAvisos?.isConnected) return caixaAvisos;
  caixaAvisos = document.createElement("div");
  caixaAvisos.className = "avisos-centrais";
  caixaAvisos.dataset.avisosCentrais = "";
  caixaAvisos.setAttribute("aria-live", "polite");
  document.body.append(caixaAvisos);
  return caixaAvisos;
}

function montarAviso(texto, tipo, acao) {
  const aviso = document.createElement("div");
  aviso.className = `aviso-central aviso-central-${tipo}`;
  aviso.dataset.avisoCentral = "";
  aviso.dataset.tipo = tipo;
  aviso.setAttribute("role", tipo === "erro" ? "alert" : "status");
  const rotulo = document.createElement("span");
  rotulo.className = "aviso-central-texto";
  rotulo.textContent = texto;
  aviso.append(rotulo);
  return { aviso, rotulo };
}

function exibirAviso({ texto, tipo, acao }) {
  const caixa = garantirCaixaAvisos();
  {
    const { aviso, rotulo } = montarAviso(texto, tipo, acao);
    if (acao?.rotulo && acao?.aoClicar) {
      const botaoAcao = document.createElement("button");
      botaoAcao.type = "button";
      botaoAcao.className = "aviso-central-acao";
      botaoAcao.dataset.avisoAcao = "";
      botaoAcao.textContent = acao.rotulo;
      botaoAcao.addEventListener("click", (evento) => {
        evento.stopPropagation();
        acao.aoClicar();
        encerrar();
      });
      aviso.append(botaoAcao);
    }
    const fechar = document.createElement("button");
    fechar.type = "button";
    fechar.className = "aviso-central-fechar";
    fechar.setAttribute("aria-label", "Fechar aviso");
    fechar.textContent = "✕";
    aviso.append(fechar);
    caixa.append(aviso);
    let timer = null;
    const encerrar = () => {
      clearTimeout(timer);
      aviso.remove();
      mostrarProximosAvisos();
    };
    fechar.addEventListener("click", encerrar);
    aviso.addEventListener("click", encerrar);
    // Erro fica um pouco mais: é o que a pessoa precisa ler.
    timer = setTimeout(encerrar, acao ? 9000 : tipo === "erro" ? 5500 : 3600);
    aviso.__encerrar = encerrar;
    aviso.__reiniciarTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(encerrar, acao ? 9000 : tipo === "erro" ? 5500 : 3600);
    };
  }
}

function mostrarProximosAvisos() {
  const caixa = garantirCaixaAvisos();
  while (
    caixa.querySelectorAll("[data-aviso-central]").length < MAX_VISIVEIS &&
    filaAvisos.length
  ) {
    exibirAviso(filaAvisos.shift());
  }
}

// opcoes.forcar (v0.28): o aviso aparece na hora, mesmo com a fila
// cheia de outros avisos — é o resultado da importação de ritmo/
// variação, que ele pediu para ver sempre na notificação padrão
// (a que some sozinha depois de um tempo), sucesso ou erro.
export function avisar(texto, tipo = "info", acao = null, opcoes = {}) {
  const mensagem = String(texto || "").trim();
  if (!mensagem) return;
  const tipoFinal = ["sucesso", "erro", "info"].includes(tipo) ? tipo : "info";
  // Mesma mensagem já visível: só renova o tempo, sem empilhar cópia.
  const caixa = garantirCaixaAvisos();
  for (const aviso of caixa.querySelectorAll("[data-aviso-central]")) {
    if (aviso.querySelector(".aviso-central-texto")?.textContent === mensagem) {
      aviso.__reiniciarTimer?.();
      return;
    }
  }
  const naFila = filaAvisos.findIndex((a) => a.texto === mensagem);
  if (naFila >= 0 && !opcoes.forcar) return;
  if (naFila >= 0) filaAvisos.splice(naFila, 1);
  if (opcoes.forcar) {
    exibirAviso({ texto: mensagem, tipo: tipoFinal, acao });
    return;
  }
  filaAvisos.push({ texto: mensagem, tipo: tipoFinal, acao });
  mostrarProximosAvisos();
}

// Aviso de tarefa em background (v0.25): barra de progresso +
// Cancelar, sem sumir sozinho enquanto roda e sem fechar no toque
// (só o Cancelar interrompe). Ao concluir/falhar, o mesmo aviso
// vira mensagem final com ação opcional e fechamento normal.
export function avisarProgresso(texto, { aoCancelar = null } = {}) {
  const caixa = garantirCaixaAvisos();
  const { aviso, rotulo } = montarAviso(texto, "info", null);
  aviso.classList.add("aviso-central-progresso");
  aviso.dataset.avisoProgresso = "";
  const barra = document.createElement("progress");
  barra.className = "aviso-central-barra";
  barra.dataset.avisoProgressoBarra = "";
  barra.max = 100;
  barra.value = 0;
  barra.setAttribute("aria-label", texto);
  aviso.append(barra);
  let cancelado = false;
  let encerrado = false;
  let timer = null;
  const encerrar = () => {
    if (encerrado) return;
    encerrado = true;
    clearTimeout(timer);
    aviso.remove();
    mostrarProximosAvisos();
  };
  if (aoCancelar) {
    const botaoCancelar = document.createElement("button");
    botaoCancelar.type = "button";
    botaoCancelar.className = "aviso-central-cancelar";
    botaoCancelar.dataset.avisoCancelar = "";
    botaoCancelar.textContent = "Cancelar";
    botaoCancelar.addEventListener("click", (evento) => {
      evento.stopPropagation();
      if (cancelado || encerrado) return;
      cancelado = true;
      botaoCancelar.disabled = true;
      rotulo.textContent = "Cancelando…";
      aoCancelar();
    });
    aviso.append(botaoCancelar);
  }
  caixa.append(aviso);
  const finalizar = (mensagem, tipo, acao) => {
    if (encerrado) return;
    aviso.className = `aviso-central aviso-central-${tipo}`;
    aviso.dataset.tipo = tipo;
    delete aviso.dataset.avisoProgresso;
    barra.remove();
    aviso.querySelector("[data-aviso-cancelar]")?.remove();
    rotulo.textContent = mensagem;
    if (acao?.rotulo && acao?.aoClicar) {
      const botaoAcao = document.createElement("button");
      botaoAcao.type = "button";
      botaoAcao.className = "aviso-central-acao";
      botaoAcao.dataset.avisoAcao = "";
      botaoAcao.textContent = acao.rotulo;
      botaoAcao.addEventListener("click", (evento) => {
        evento.stopPropagation();
        acao.aoClicar();
        encerrar();
      });
      aviso.append(botaoAcao);
    }
    const fechar = document.createElement("button");
    fechar.type = "button";
    fechar.className = "aviso-central-fechar";
    fechar.setAttribute("aria-label", "Fechar aviso");
    fechar.textContent = "✕";
    fechar.addEventListener("click", encerrar);
    aviso.append(fechar);
    aviso.addEventListener("click", encerrar);
    timer = setTimeout(encerrar, acao ? 9000 : tipo === "erro" ? 5500 : 3600);
    aviso.__encerrar = encerrar;
    aviso.__reiniciarTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(encerrar, acao ? 9000 : tipo === "erro" ? 5500 : 3600);
    };
  };
  return {
    atualizar(fracao, novoTexto) {
      if (encerrado || cancelado) return;
      if (Number.isFinite(fracao)) {
        barra.value = Math.max(0, Math.min(100, fracao * 100));
      }
      if (novoTexto) rotulo.textContent = novoTexto;
    },
    concluir(mensagem, acao = null) { finalizar(mensagem, "sucesso", acao); },
    falhar(mensagem, tipo = "erro") { finalizar(mensagem, tipo, null); },
    fechar: encerrar,
    get cancelado() { return cancelado; },
  };
}
