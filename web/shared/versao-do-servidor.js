// Depois de um "Atualizar agora", a TV e o totem (sem teclado, presos na parede) continuariam com as telas da
// versão antiga até alguém recarregá-las. Elas conferem a versão do servidor a cada vez que carregam a configuração
// (também ao reconectar, depois que o servidor reinicia) e recarregam sozinhas quando estão livres.

/** Enquanto a tela está ocupada (anúncio na TV, paciente no totem), confere de novo a cada tanto. */
const ESPERA_PARA_RECARREGAR_MS = 5000;

export class VersaoDoServidor {
  /**
   * @param {{ recarregar?: () => void, aguardar?: (tarefa: () => void) => void }} [dependencias]
   *   recarregar: recarrega a página; aguardar: confere de novo mais tarde
   */
  constructor({ recarregar = () => window.location.reload(), aguardar = (tarefa) => { setTimeout(tarefa, ESPERA_PARA_RECARREGAR_MS); } } = {}) {
    this.recarregar = recarregar;
    this.aguardar = aguardar;
    /** @type {string | null} a versão com que esta página abriu */
    this.daPagina = null;
    this.recarregando = false;
  }

  /**
   * @param {string | undefined} versao a do servidor agora (/api/config); sem ela (servidor antigo), não faz nada
   * @param {() => boolean} estaLivre se a tela pode recarregar agora
   * @returns {void}
   */
  conferir(versao, estaLivre) {
    if (!versao) return;
    if (this.daPagina === null) this.daPagina = versao;
    if (versao === this.daPagina || this.recarregando) return;
    this.recarregando = true;
    const tentar = () => (estaLivre() ? this.recarregar() : this.aguardar(tentar));
    tentar();
  }
}
