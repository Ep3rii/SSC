// Estilo "Painel de guichês": um bloco por local, cada um com a última senha que chamou hoje. O mais recente fica na
// cor da clínica; os que chamaram há mais tempo ficam mais calmos, para o olho ir primeiro ao que é novo. Na chamada,
// o bloco do local cresce até cobrir o quadro e depois volta ao lugar.
/** @import { ChamadaNaTv, PostoNaTv } from './regras-da-tv.js' */
import { escaparHtml } from '../shared/escapar-html.js';
import { htmlDasEtiquetas } from './chamadas-na-tela.js';
import { colunasDoQuadro, tempoDesdeAChamada } from './regras-da-tv.js';

/** Depois disso, a senha do bloco perde a cor forte. */
const ANTIGA_MS = 8 * 60_000;
/** O tempo das transições de crescer e voltar (tv-guiches.css). */
const VOLTA_MS = 600;
const SUMIR_CONTEUDO_MS = 250;

/** @param {number} ms @returns {Promise<void>} */
const esperar = (ms) => new Promise((pronto) => { setTimeout(pronto, ms); });

/** @param {string | null} chamadaEm @returns {number} milissegundos desde a chamada (o horário é o local do servidor) */
function idadeDaChamada(chamadaEm) {
  const quando = Date.parse((chamadaEm ?? '').replace(' ', 'T'));
  return Number.isNaN(quando) ? Infinity : Date.now() - quando;
}

/** Paciente e profissional ficam num lugar fixo do bloco, mesmo vazios: as senhas alinham na linha do quadro. @param {ChamadaNaTv} chamada */
const quemFoiChamado = (chamada) => `${chamada.paciente ? `<div class="pessoa">${escaparHtml(chamada.paciente)}</div>` : ''}
  ${chamada.profissional ? `<div class="profissional">${escaparHtml(chamada.profissional)}</div>` : ''}`;

/** @param {PostoNaTv} posto @param {number | null} idDaMaisRecente @returns {string} */
function blocoDoPosto({ id, nome, chamada }, idDaMaisRecente) {
  if (!chamada) {
    return `<article class="posto livre" data-local="${id}"><div class="nome">${escaparHtml(nome)}</div><div class="codigo">—</div>
      <div class="sobre"></div><div class="rodape-do-posto"><span class="quando">Ainda não chamou</span></div></article>`;
  }
  const recente = chamada.id === idDaMaisRecente;
  const antiga = !recente && idadeDaChamada(chamada.chamada_em) > ANTIGA_MS;
  return `<article class="posto${recente ? ' recente' : ''}${antiga ? ' antiga' : ''}" data-local="${id}">
      <div class="nome">${escaparHtml(nome)}</div>
      <div class="codigo">${escaparHtml(chamada.codigo)}</div>
      <div class="sobre">${quemFoiChamado(chamada)}</div>
      <div class="rodape-do-posto"><span class="quando">${escaparHtml(tempoDesdeAChamada(chamada.chamada_em, new Date()))}</span>${htmlDasEtiquetas(chamada)}</div>
    </article>`;
}

/** @param {Element} elemento @returns {Partial<CSSStyleDeclaration>} a posição dele na tela */
function caixaDe(elemento) {
  const { top, left, width, height } = elemento.getBoundingClientRect();
  return { top: `${top}px`, left: `${left}px`, width: `${width}px`, height: `${height}px` };
}

export class QuadroDeGuiches {
  /** @param {{ elemento: HTMLElement }} dependencias */
  constructor({ elemento }) {
    this.elemento = elemento;
    /** @type {PostoNaTv[]} */
    this.postos = [];
    /** @type {HTMLElement | null} a chamada crescida, enquanto é anunciada */
    this.grande = null;
    window.addEventListener('resize', () => this.ajustarColunas());
  }

  /** @param {PostoNaTv[]} postos @returns {void} */
  desenhar(postos) {
    this.postos = postos;
    /** @type {ChamadaNaTv | null} */
    let maisRecente = null;
    for (const { chamada } of postos) {
      if (chamada && (!maisRecente || (chamada.chamada_em ?? '') > (maisRecente.chamada_em ?? ''))) maisRecente = chamada;
    }
    this.elemento.innerHTML = postos.map((posto) => blocoDoPosto(posto, maisRecente?.id ?? null)).join('');
    this.ajustarColunas();
  }

  /** @returns {void} */
  ajustarColunas() {
    const emPe = window.innerHeight > window.innerWidth;
    this.elemento.style.setProperty('--colunas', String(colunasDoQuadro(this.postos.length, emPe)));
  }

  /** O bloco do local cresce até cobrir o quadro. @param {ChamadaNaTv} chamada @returns {void} */
  mostrar(chamada) {
    const grande = document.createElement('section');
    grande.className = 'chamada-do-posto';
    grande.setAttribute('aria-live', 'assertive');
    // para voltar ao bloco certo depois de o quadro ser redesenhado
    grande.dataset.local = String(chamada.local_id ?? '');
    grande.innerHTML = `${htmlDasEtiquetas(chamada)}<div class="nome">${escaparHtml(chamada.local ?? '')}</div>
      <div class="codigo">${escaparHtml(chamada.codigo)}</div>${quemFoiChamado(chamada)}`;
    Object.assign(grande.style, this.caixaDoPosto(chamada));
    document.body.append(grande);
    this.grande = grande;
    // dois quadros: o navegador desenha o bloco no lugar antes de começar a crescer
    requestAnimationFrame(() => requestAnimationFrame(() => {
      Object.assign(grande.style, caixaDe(this.elemento));
      grande.classList.add('aberta');
    }));
  }

  /** @returns {Promise<void>} */
  async esconder() {
    const grande = this.grande;
    if (!grande) return;
    grande.classList.remove('aberta');
    await esperar(SUMIR_CONTEUDO_MS);
    // o quadro pode ter sido redesenhado com a senha nova: o bloco é procurado de novo
    const chamada = { local_id: Number(grande.dataset.local) };
    Object.assign(grande.style, this.caixaDoPosto(chamada));
    await esperar(VOLTA_MS);
    grande.remove();
    if (this.grande === grande) this.grande = null;
  }

  /**
   * De onde a chamada cresce e para onde volta: o bloco do local; um local fora do quadro cresce do centro.
   * @param {Pick<ChamadaNaTv, 'local_id'>} chamada @returns {Partial<CSSStyleDeclaration>}
   */
  caixaDoPosto({ local_id: localId }) {
    const posto = this.elemento.querySelector(`[data-local="${Number(localId)}"]`);
    if (posto) return caixaDe(posto);
    const quadro = this.elemento.getBoundingClientRect();
    return { top: `${quadro.top + quadro.height / 2}px`, left: `${quadro.left + quadro.width / 2}px`, width: '0px', height: '0px' };
  }
}
