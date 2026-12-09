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

/** Alterna entre a escolha do atendimento e o resultado, e volta sozinho ao início. */
export class TelaDoTotem {
  constructor() {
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
