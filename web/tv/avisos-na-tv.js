// Avisos da clínica na área principal da TV, nos intervalos entre as chamadas. Uma chamada tira o aviso na
// hora; depois de 20 s sem chamada, os avisos voltam, cada um pela sua duração.
/** @import { AvisoNaTv } from './regras-da-tv.js' */
import { escaparHtml } from '../shared/escapar-html.js';
import { avisoDoMomento, podeMostrarAvisos } from './regras-dos-avisos.js';

const CONFERIR_A_CADA_MS = 1000;

/** @param {AvisoNaTv} aviso @returns {string} */
function conteudoDoAviso({ tipo, titulo, mensagem, imagem }) {
  if (tipo === 'imagem') return `<img class="aviso-imagem" src="/midia-da-tv/${escaparHtml(imagem ?? '')}" alt="${escaparHtml(titulo ?? '')}">`;
  return `
    <div class="aviso-texto">
      <h2 class="aviso-titulo">${escaparHtml(titulo ?? '')}</h2>
      ${mensagem ? `<p class="aviso-mensagem">${escaparHtml(mensagem)}</p>` : ''}
    </div>`;
}

export class AvisosNaTv {
  /**
   * @param {{ area: HTMLElement, aoMudar: (mostrando: boolean) => void, agora?: () => number }} dependencias
   * aoMudar avisa a TV para pôr a chamada atual na lista lateral enquanto um aviso ocupa o lugar dela
   */
  constructor({ area, aoMudar, agora = () => Date.now() }) {
    this.area = area;
    this.aoMudar = aoMudar;
    this.agora = agora;
    /** @type {AvisoNaTv[]} */
    this.avisos = [];
    // ao abrir, a chamada atual aparece primeiro
    this.ultimaChamadaEm = agora();
    /** @type {number | null} */
    this.inicioDoRevezamento = null;
    /** @type {string | null} */
    this.chaveNaTela = null;
  }

  /** @returns {void} */
  iniciar() {
    setInterval(() => this.conferir(), CONFERIR_A_CADA_MS);
  }

  /** Lista nova (cadastro alterado ou outro dia): recomeça o revezamento. @param {AvisoNaTv[]} avisos @returns {void} */
  definir(avisos) {
    this.avisos = avisos;
    // carrega as imagens antes, para não aparecer um quadro em branco na troca
    for (const { imagem } of avisos) if (imagem) new Image().src = `/midia-da-tv/${imagem}`;
    this.inicioDoRevezamento = null;
    this.conferir();
  }

  /** @returns {void} */
  registrarChamada() {
    this.ultimaChamadaEm = this.agora();
    this.esconder();
  }

  /** @returns {void} */
  conferir() {
    const agora = this.agora();
    if (!podeMostrarAvisos({ agora, ultimaChamadaEm: this.ultimaChamadaEm, quantos: this.avisos.length })) {
      this.esconder();
      return;
    }
    this.inicioDoRevezamento ??= agora;
    this.mostrar(this.avisos[avisoDoMomento(this.avisos, agora - this.inicioDoRevezamento)]);
  }

  /** @param {AvisoNaTv} aviso @returns {void} */
  mostrar(aviso) {
    const chave = `${aviso.id}-${aviso.tipo}-${aviso.imagem ?? aviso.titulo}`;
    if (chave === this.chaveNaTela) return;
    this.chaveNaTela = chave;
    this.area.innerHTML = conteudoDoAviso(aviso);
    this.area.classList.remove('oculto');
    // reinicia a transição de entrada a cada troca
    this.area.classList.remove('entrando');
    void this.area.offsetWidth;
    this.area.classList.add('entrando');
    this.aoMudar(true);
  }

  /** @returns {void} */
  esconder() {
    this.inicioDoRevezamento = null;
    if (this.chaveNaTela === null) return;
    this.chaveNaTela = null;
    this.area.classList.add('oculto');
    this.area.innerHTML = '';
    this.aoMudar(false);
  }
}
