/** @import { ChamadaNaTv } from './regras-da-tv.js' */
import { estiloDaCorDoTipo } from '../shared/cor-do-tipo.js';
import { encaixarTexto } from '../shared/encaixar-texto.js';
import { escaparHtml } from '../shared/escapar-html.js';
import { logoOuSimboloDoSsc } from '../shared/marca-da-clinica.js';
import { classeDoTipo, etiquetasDaChamada, tempoDesdeAChamada } from './regras-da-tv.js';

const CHAMADAS_NO_HISTORICO = 3;

/** Preferencial e "chamando novamente", escritos: de longe, a cor de um detalhe não basta. @param {ChamadaNaTv} chamada @returns {string} */
export function htmlDasEtiquetas(chamada) {
  const textos = etiquetasDaChamada(chamada);
  if (!textos.length) return '';
  return `<div class="etiquetas">${textos.map((texto) => `<span class="etiqueta ${texto === 'Preferencial' ? 'preferencial' : 'repetida'}">${escaparHtml(texto)}</span>`).join('')}</div>`;
}

/** @param {ChamadaNaTv} chamada @returns {string} senha, paciente, local e profissional */
export function blocoDaChamada(chamada) {
  return `
    ${htmlDasEtiquetas(chamada)}
    <div class="rotulo">SENHA</div>
    <div class="codigo">${escaparHtml(chamada.codigo)}</div>
    ${chamada.paciente ? `<div class="paciente">${escaparHtml(chamada.paciente)}</div>` : ''}
    <div class="traco"></div>
    <div class="local">${escaparHtml(chamada.local || '')}</div>
    ${chamada.profissional ? `<div class="profissional">${escaparHtml(chamada.profissional)}</div>` : ''}`;
}

/** Abaixo disso o local fica pequeno demais para ler de longe; daí em diante valem as 3 linhas do CSS. */
const MENOR_LETRA_DO_LOCAL = 20;
/** As letras da Poppins (acentos, "ç") passam um pouco da altura da linha: isso não é transbordar. */
const FOLGA_DAS_LETRAS = 0.4;

/**
 * O local inteiro, em até 3 linhas, com a letra diminuindo até caber: cortar perderia o número da sala.
 * @param {HTMLElement} cartao @returns {void}
 */
function encaixarLocal(cartao) {
  const local = /** @type {HTMLElement | null} */ (cartao.querySelector('.local'));
  if (!local?.clientWidth) return;
  local.style.fontSize = '';
  let tamanho = Number.parseFloat(getComputedStyle(local).fontSize);
  const cabe = () => local.scrollHeight <= local.clientHeight + tamanho * FOLGA_DAS_LETRAS && cartao.scrollHeight <= cartao.clientHeight + 2;
  while (tamanho > MENOR_LETRA_DO_LOCAL && !cabe()) {
    tamanho = Math.max(MENOR_LETRA_DO_LOCAL, tamanho * 0.95);
    local.style.fontSize = `${tamanho}px`;
  }
}

/**
 * Local ou nome muito longo: usa a versão compacta, que cabe sem cortar. O código com prefixo de 2 letras (MM001)
 * diminui até caber na largura, o que importa na TV em pé.
 * @param {HTMLElement} cartao @returns {void}
 */
export function compactarSeNaoCouber(cartao) {
  cartao.classList.remove('compacta');
  if (cartao.scrollHeight > cartao.clientHeight + 2) cartao.classList.add('compacta');
  encaixarTexto(cartao.querySelector('.codigo'), { menor: 24, somenteLargura: true });
  encaixarLocal(cartao);
}

/** No histórico, tira os cartões que não cabem na altura da TV. @param {HTMLElement} lista @returns {void} */
function limitarHistorico(lista) {
  while (lista.children.length > 1 && lista.scrollHeight > lista.clientHeight + 2) lista.lastElementChild?.remove();
}

/** @param {ChamadaNaTv} chamada @returns {string} */
function itemDoHistorico(chamada) {
  return `
    <li class="${classeDoTipo(chamada)}"${estiloDaCorDoTipo(chamada.tipo_cor, '--cor-do-tipo')}>
      <span class="h-codigo">${escaparHtml(chamada.codigo)}</span>
      <span class="h-local">${escaparHtml(chamada.local || '')}</span>
      ${chamada.paciente ? `<span class="h-paciente">${escaparHtml(chamada.paciente)}</span>` : ''}
      <span class="h-quando">${chamada.prioridade ? '<b>Preferencial</b> · ' : ''}${escaparHtml(tempoDesdeAChamada(chamada.chamada_em, new Date()))}</span>
    </li>`;
}

/** Destaca a chamada atual e lista as anteriores; anima só quando ela muda (inclusive rechamada). */
export class ChamadasNaTela {
  /** @param {{ atual: HTMLElement, historico: HTMLElement }} elementos */
  constructor({ atual, historico }) {
    this.atual = atual;
    this.historico = historico;
    /** @type {string | null} */
    this.chaveDaAtual = null;
    /** @type {ChamadaNaTv[]} */
    this.ultimas = [];
    /** com um aviso no lugar da chamada atual, ela vai para o topo da lista lateral */
    this.comAviso = false;
    // a TV trocou de resolução (ou a janela mudou): a conta de "cabe?" muda junto
    window.addEventListener('resize', () => compactarSeNaoCouber(this.atual));
  }

  /** @param {ChamadaNaTv[]} chamadas da mais recente para a mais antiga @returns {void} */
  desenhar(chamadas) {
    this.ultimas = chamadas;
    const [atual, ...anteriores] = chamadas;
    if (atual) this.desenharAtual(atual);
    else this.desenharEspera();
    this.historico.innerHTML = (this.comAviso ? chamadas : anteriores).slice(0, CHAMADAS_NO_HISTORICO).map(itemDoHistorico).join('');
    limitarHistorico(this.historico);
  }

  /** @param {boolean} comAviso @returns {void} */
  mostrarComAviso(comAviso) {
    if (comAviso === this.comAviso) return;
    this.comAviso = comAviso;
    this.desenhar(this.ultimas);
  }

  /** @param {ChamadaNaTv} chamada @returns {void} */
  desenharAtual(chamada) {
    const chave = `${chamada.id}-${chamada.vezes_chamada}`;
    this.atual.className = 'chamada-atual';
    this.atual.innerHTML = blocoDaChamada(chamada);
    compactarSeNaoCouber(this.atual);
    if (this.chaveDaAtual && this.chaveDaAtual !== chave) {
      // ler offsetWidth reinicia a animação CSS mesmo se a classe já estava aplicada
      void this.atual.offsetWidth;
      this.atual.classList.add('nova');
    }
    this.chaveDaAtual = chave;
  }

  /** Sem chamadas, a tela é da clínica: o logo e o nome dela, grandes. @returns {void} */
  desenharEspera() {
    const clinica = document.getElementById('nome-clinica')?.textContent ?? '';
    this.atual.className = 'chamada-atual vazio';
    this.atual.innerHTML = `<img class="simbolo" src="${escaparHtml(logoOuSimboloDoSsc())}" alt="">
      ${clinica ? `<div class="clinica-na-espera">${escaparHtml(clinica)}</div>` : ''}<p>Aguardando chamadas</p>`;
  }
}
