// Avisos da clínica na área principal da TV, nos intervalos entre as chamadas. Uma chamada tira o aviso na
// hora; depois do intervalo sem chamada (20 s, ou o que o gerente escolheu), os avisos voltam, cada um pela sua
// duração. Os dias já vêm filtrados do servidor; o horário a TV confere pelo próprio relógio. Vídeo toca sem som.
/** @import { AvisoNaTv } from './regras-da-tv.js' */
import { escaparHtml } from '../shared/escapar-html.js';
import { INTERVALO_SEM_CHAMADA_MS, avisoDoMomento, montarRodada, noHorario, podeMostrarAvisos } from './regras-dos-avisos.js';

const CONFERIR_A_CADA_MS = 1000;

/** @param {number} agora @returns {string} HH:MM no relógio da TV */
const horaMinuto = (agora) => new Date(agora).toTimeString().slice(0, 5);

/** @param {AvisoNaTv} aviso @returns {string} */
function conteudoDoAviso({ tipo, titulo, mensagem, imagem, video }) {
  if (tipo === 'imagem') return `<img class="aviso-imagem" src="/midia-da-tv/${escaparHtml(imagem ?? '')}" alt="${escaparHtml(titulo ?? '')}">`;
  // muted: a TV fala as chamadas, e os navegadores só tocam sozinhos o vídeo sem som
  if (tipo === 'video') return `<video class="aviso-video" src="/midia-da-tv/${escaparHtml(video ?? '')}" muted autoplay playsinline preload="auto"></video>`;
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
    /** a rodada em curso; muda quando entra ou sai um horário */
    this.chaveDaRodada = '';
    this.intervaloMs = INTERVALO_SEM_CHAMADA_MS;
    /** na recepção serena os avisos são a tela: não saem para a chamada nem esperam o intervalo */
    this.sempre = false;
  }

  /** O gerente escolhe na tela TVs › Avisos. @param {number} segundos @returns {void} */
  definirIntervalo(segundos) {
    this.intervaloMs = Number.isFinite(segundos) && segundos > 0 ? segundos * 1000 : INTERVALO_SEM_CHAMADA_MS;
  }

  /** @param {boolean} sempre @returns {void} */
  definirSempre(sempre) {
    if (sempre === this.sempre) return;
    this.sempre = sempre;
    this.conferir();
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
    if (this.sempre) return;
    this.ultimaChamadaEm = this.agora();
    this.esconder();
  }

  /** @param {number} agora @returns {AvisoNaTv[]} os avisos do horário de agora, com as repetições da frequência */
  rodadaDeAgora(agora) {
    const rodada = montarRodada(this.avisos.filter(({ horarios }) => noHorario(horarios, horaMinuto(agora))));
    const chave = rodada.map(({ id }) => id).join(',');
    // entrou ou saiu um horário: a rodada nova começa do primeiro
    if (chave !== this.chaveDaRodada) {
      this.chaveDaRodada = chave;
      this.inicioDoRevezamento = null;
    }
    return rodada;
  }

  /** @returns {void} */
  conferir() {
    const agora = this.agora();
    const rodada = this.rodadaDeAgora(agora);
    if (!podeMostrarAvisos({ agora, ultimaChamadaEm: this.ultimaChamadaEm, quantos: rodada.length, intervaloMs: this.sempre ? 0 : this.intervaloMs })) {
      this.esconder();
      return;
    }
    this.inicioDoRevezamento ??= agora;
    const posicao = avisoDoMomento(rodada, agora - this.inicioDoRevezamento);
    this.mostrar(rodada[posicao], posicao);
  }

  /** @param {AvisoNaTv} aviso @param {number} posicao na rodada: o mesmo aviso repetido em seguida recomeça (ex.: o vídeo) @returns {void} */
  mostrar(aviso, posicao) {
    const chave = `${posicao}-${aviso.id}-${aviso.tipo}-${aviso.imagem ?? aviso.video ?? aviso.titulo}`;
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
