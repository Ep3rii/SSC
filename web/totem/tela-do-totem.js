/** @param {string} seletor @returns {HTMLElement} */
export const elementoDoTotem = (seletor) => /** @type {HTMLElement} */ (document.querySelector(seletor));

/** Desfaz o aviso "Gerando sua senha…" do botão. @param {HTMLButtonElement} opcao @returns {void} */
function liberarOpcao(opcao) {
  opcao.disabled = false;
  const descricao = /** @type {HTMLElement | null} */ (opcao.querySelector('.descricao'));
  if (!descricao) return;
  if (descricao.dataset.criadaParaOAviso) descricao.remove();
  else if (descricao.dataset.original) descricao.textContent = descricao.dataset.original;
}

/**
 * Depois de voltar ao início, as opções ignoram toques por este tempo: o botão Concluir fica sobre elas, e o segundo
 * toque de um toque duplo emitiria outra senha (às vezes preferencial, que passa à frente).
 */
const TOQUES_IGNORADOS_NA_VOLTA_MS = 800;

/** Alterna entre a escolha do atendimento e o resultado, e volta sozinho ao início. */
export class TelaDoTotem {
  /** @param {{ agora?: () => number }} [dependencias] agora: o relógio, em ms */
  constructor({ agora = () => Date.now() } = {}) {
    this.agora = agora;
    /** @type {number} quando as opções voltam a aceitar toques */
    this.toquesLiberadosEm = 0;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.temporizadorDeVolta = undefined;
    /** @type {ReturnType<typeof setInterval> | undefined} */
    this.temporizadorDaContagem = undefined;
    /** @type {(() => void) | null} */
    this.pendenteNaVolta = null;
  }

  /** Paciente escolhendo ou vendo a senha. @returns {boolean} */
  ocupada() {
    return !elementoDoTotem('#resultado').classList.contains('oculto') || Boolean(document.querySelector('.opcao:disabled'));
  }

  /** As opções aceitam toque (não acabaram de aparecer sob o dedo de quem tocou em Concluir). @returns {boolean} */
  aceitaToque() {
    return this.agora() >= this.toquesLiberadosEm && !document.body.classList.contains('fora-do-ar');
  }

  /** @param {() => void} tarefa executada na próxima volta ao início @returns {void} */
  aoVoltarAoInicio(tarefa) {
    this.pendenteNaVolta = tarefa;
  }

  /** @param {'escolha' | 'resultado'} parte @returns {void} */
  mostrar(parte) {
    elementoDoTotem('#escolha').classList.toggle('oculto', parte !== 'escolha');
    elementoDoTotem('#resultado').classList.toggle('oculto', parte !== 'resultado');
  }

  /** @returns {void} */
  voltarAoInicio() {
    this.pararContagem();
    this.toquesLiberadosEm = this.agora() + TOQUES_IGNORADOS_NA_VOLTA_MS;
    this.mostrar('escolha');
    elementoDoTotem('#resultado').classList.remove('erro');
    elementoDoTotem('#voltar').textContent = 'Concluir';
    document.querySelectorAll('.opcao').forEach((opcao) => liberarOpcao(/** @type {HTMLButtonElement} */ (opcao)));
    this.pendenteNaVolta?.();
    this.pendenteNaVolta = null;
  }

  /**
   * O botão mostra quantos segundos faltam para voltar ao início. Na tela de erro ele diz "Tentar de novo": voltar
   * ao início é exatamente isso.
   * @param {number} segundos @param {string} [rotulo] @returns {void}
   */
  voltarEm(segundos, rotulo = 'Concluir') {
    this.pararContagem();
    let restantes = segundos;
    const botao = elementoDoTotem('#voltar');
    const mostrarContagem = () => { botao.textContent = `${rotulo} (${restantes})`; };
    mostrarContagem();
    this.temporizadorDaContagem = setInterval(() => {
      restantes -= 1;
      if (restantes > 0) mostrarContagem();
    }, 1000);
    this.temporizadorDeVolta = setTimeout(() => this.voltarAoInicio(), segundos * 1000);
  }

  /** @returns {void} */
  pararContagem() {
    clearTimeout(this.temporizadorDeVolta);
    clearInterval(this.temporizadorDaContagem);
  }

  /**
   * Sem conexão com o servidor: a tela de escolha avisa e as opções param (body.fora-do-ar no totem.css), em vez de o
   * paciente descobrir só depois de tocar.
   * @param {boolean} foraDoAr @returns {void}
   */
  marcarForaDoAr(foraDoAr) {
    document.body.classList.toggle('fora-do-ar', foraDoAr);
    elementoDoTotem('#aviso-fora-do-ar').classList.toggle('oculto', !foraDoAr);
  }

  /** O botão tocado avisa que a senha está sendo gerada; todos ficam bloqueados. @param {HTMLElement} tocado @returns {void} */
  bloquearOpcoes(tocado) {
    document.querySelectorAll('.opcao').forEach((opcao) => { /** @type {HTMLButtonElement} */ (opcao).disabled = true; });
    let descricao = /** @type {HTMLElement | null} */ (tocado.querySelector('.descricao'));
    if (!descricao) {
      // tipo cadastrado sem descrição: o aviso entra no lugar dela
      descricao = document.createElement('span');
      descricao.className = 'descricao';
      descricao.dataset.criadaParaOAviso = '1';
      tocado.append(descricao);
    }
    descricao.dataset.original ||= descricao.textContent ?? '';
    descricao.textContent = 'Gerando sua senha…';
  }
}
