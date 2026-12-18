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
    return this.agora() >= this.toquesLiberadosEm;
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

  /** O botão Concluir mostra quantos segundos faltam. @param {number} segundos @returns {void} */
  voltarEm(segundos) {
    this.pararContagem();
    let restantes = segundos;
    const botao = elementoDoTotem('#voltar');
    const mostrarContagem = () => { botao.textContent = `Concluir (${restantes})`; };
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
