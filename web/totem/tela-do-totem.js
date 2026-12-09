/** @param {string} seletor @returns {HTMLElement} */
export const elementoDoTotem = (seletor) => /** @type {HTMLElement} */ (document.querySelector(seletor));

/** Alterna entre a escolha do atendimento e o resultado, e volta sozinho ao início. */
export class TelaDoTotem {
  constructor() {
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.temporizadorDeVolta = undefined;
    /** @type {ReturnType<typeof setInterval> | undefined} */
    this.temporizadorDaContagem = undefined;
  }

  /** @param {'escolha' | 'resultado'} parte @returns {void} */
  mostrar(parte) {
    elementoDoTotem('#escolha').classList.toggle('oculto', parte !== 'escolha');
    elementoDoTotem('#resultado').classList.toggle('oculto', parte !== 'resultado');
  }

  /** @returns {void} */
  voltarAoInicio() {
    this.pararContagem();
    this.mostrar('escolha');
    elementoDoTotem('#resultado').classList.remove('erro');
    elementoDoTotem('#voltar').textContent = 'Concluir';
    document.querySelectorAll('.opcao').forEach((opcao) => {
      /** @type {HTMLButtonElement} */ (opcao).disabled = false;
      const descricao = /** @type {HTMLElement} */ (opcao.querySelector('.descricao'));
      if (descricao.dataset.original) descricao.textContent = descricao.dataset.original;
    });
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

  /** O botão tocado avisa que a senha está sendo gerada; os dois ficam bloqueados. @param {string} prioridade @returns {void} */
  bloquearOpcoes(prioridade) {
    document.querySelectorAll('.opcao').forEach((opcao) => {
      const botao = /** @type {HTMLButtonElement} */ (opcao);
      botao.disabled = true;
      if (botao.dataset.prioridade !== prioridade) return;
      const descricao = /** @type {HTMLElement} */ (botao.querySelector('.descricao'));
      descricao.dataset.original ||= descricao.textContent ?? '';
      descricao.textContent = 'Gerando sua senha…';
    });
  }
}
