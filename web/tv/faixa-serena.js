// Estilo "Recepção serena": os avisos e vídeos da clínica na tela toda e as chamadas numa faixa na cor dela. Na
// chamada, os avisos escurecem, o vídeo para e um cartão grande com a senha entra pelo lado da faixa.
/** @import { ChamadaNaTv } from './regras-da-tv.js' */
import { escaparHtml } from '../shared/escapar-html.js';
import { htmlDasEtiquetas } from './chamadas-na-tela.js';
import { tempoDesdeAChamada } from './regras-da-tv.js';

const CHAMADAS_ANTERIORES = 3;

/** @param {ChamadaNaTv} chamada @returns {string} */
const pessoaChamada = (chamada) => (chamada.paciente ? `<div class="pessoa">${escaparHtml(chamada.paciente)}</div>` : '');

/** @param {ChamadaNaTv} chamada @returns {string} */
const itemAnterior = (chamada) => `<li><span class="codigo">${escaparHtml(chamada.codigo)}</span>
  <span class="local">${escaparHtml(chamada.local ?? '')}</span><span class="quando">${escaparHtml(tempoDesdeAChamada(chamada.chamada_em, new Date()))}</span></li>`;

export class FaixaSerena {
  /** @param {{ agora: HTMLElement, anteriores: HTMLElement, palco: HTMLElement, cartao: HTMLElement }} elementos */
  constructor({ agora, anteriores, palco, cartao }) {
    this.agora = agora;
    this.anteriores = anteriores;
    this.palco = palco;
    this.cartao = cartao;
  }

  /** @param {ChamadaNaTv[]} chamadas da mais recente para a mais antiga @returns {void} */
  desenhar(chamadas) {
    const [atual, ...antes] = chamadas;
    this.agora.innerHTML = atual
      ? `<div class="codigo">${escaparHtml(atual.codigo)}</div><div class="local">${escaparHtml(atual.local ?? '')}</div>${pessoaChamada(atual)}${htmlDasEtiquetas(atual)}`
      : '<p class="sem-chamadas">Nenhuma chamada ainda</p>';
    this.anteriores.innerHTML = antes.slice(0, CHAMADAS_ANTERIORES).map(itemAnterior).join('');
  }

  /** @param {ChamadaNaTv} chamada @returns {void} */
  mostrar(chamada) {
    this.cartao.innerHTML = `${htmlDasEtiquetas(chamada)}<div class="codigo">${escaparHtml(chamada.codigo)}</div>
      <div class="local">${escaparHtml(chamada.local ?? '')}</div>${pessoaChamada(chamada)}
      ${chamada.profissional ? `<div class="profissional">${escaparHtml(chamada.profissional)}</div>` : ''}`;
    this.palco.classList.add('chamando');
    // o vídeo para durante a chamada e continua de onde estava
    this.palco.querySelectorAll('video').forEach((video) => video.pause());
    this.cartao.classList.add('aberto');
  }

  /** @returns {void} */
  esconder() {
    this.cartao.classList.remove('aberto');
    this.palco.classList.remove('chamando');
    this.palco.querySelectorAll('video').forEach((video) => { video.play().catch(() => {}); });
  }
}
