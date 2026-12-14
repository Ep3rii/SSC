/** @import { ChamadaNaTv } from './regras-da-tv.js' */
import { estiloDaCorDoTipo } from '../shared/cor-do-tipo.js';
import { encaixarTexto } from '../shared/encaixar-texto.js';
import { escaparHtml } from '../shared/escapar-html.js';
import { logoOuSimboloDoSsc } from '../shared/marca-da-clinica.js';
import { classeDoTipo } from './regras-da-tv.js';

const CHAMADAS_NO_HISTORICO = 3;

/** @param {ChamadaNaTv} chamada @returns {string} senha, paciente, local e profissional */
export function blocoDaChamada(chamada) {
  return `
    <div class="rotulo">SENHA</div>
    <div class="codigo">${escaparHtml(chamada.codigo)}</div>
    ${chamada.paciente ? `<div class="paciente">${escaparHtml(chamada.paciente)}</div>` : ''}
    <div class="traco"></div>
    <div class="local">${escaparHtml(chamada.local || '')}</div>
    ${chamada.profissional ? `<div class="profissional">${escaparHtml(chamada.profissional)}</div>` : ''}`;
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

  /** @returns {void} */
  desenharEspera() {
    this.atual.className = 'chamada-atual vazio';
    this.atual.innerHTML = `<img class="simbolo" src="${escaparHtml(logoOuSimboloDoSsc())}" alt=""><p>Aguardando chamadas</p>`;
  }
}
