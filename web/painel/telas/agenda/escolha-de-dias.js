// Calendário da janela "Dias sem atendimento": clique marca e desmarca um dia; Shift+clique marca o período
// desde o último dia clicado. Dias que já passaram e os já cadastrados não podem ser marcados.
/** @import { DiaSemAtendimento } from '../../tipos-do-painel' */
import { DIAS_DA_SEMANA, MESES, deIso, diasDaGrade, paraIso, somarDias } from '../../componentes/datas-iso.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { desenharIcone } from '../../nucleo/icones.js';

/** Um recesso maior que isso é engano de clique. */
const MAXIMO_NO_PERIODO = 62;

export class EscolhaDeDias {
  constructor() {
    const hoje = /** @type {Date} */ (deIso(dataIsoLocal()));
    this.mes = new Date(hoje.getFullYear(), hoje.getMonth(), 1, 12);
    /** @type {Set<string>} */
    this.marcados = new Set();
    /** @type {string | null} */
    this.ultimoClicado = null;
    /** @type {DiaSemAtendimento[]} */
    this.cadastrados = [];
  }

  /** @param {string} iso @returns {string | null} a descrição, se o dia já está cadastrado (no ano ou todo ano) */
  descricaoCadastrada(iso) {
    return this.cadastrados.find(({ data, todo_ano: todoAno }) => (todoAno ? data.slice(5) === iso.slice(5) : data === iso))?.descricao ?? null;
  }

  /** @param {string} iso @returns {boolean} */
  podeMarcar(iso) {
    return iso >= dataIsoLocal() && !this.descricaoCadastrada(iso);
  }

  /** @param {Date} dia @returns {string} */
  botaoDoDia(dia) {
    const iso = paraIso(dia);
    const cadastrado = this.descricaoCadastrada(iso);
    const marcado = this.marcados.has(iso);
    const classes = ['dia-escolha', dia.getMonth() !== this.mes.getMonth() && 'fora', cadastrado && 'ja-cadastrado', marcado && 'marcado'].filter(Boolean).join(' ');
    const rotulo = `${dia.getDate()} de ${MESES[dia.getMonth()]}${cadastrado ? `, já cadastrado: ${cadastrado}` : ''}`;
    return `<button type="button" class="${classes}" data-dia="${iso}" aria-pressed="${marcado}" aria-label="${escaparHtml(rotulo)}"
        ${cadastrado ? `title="${escaparHtml(cadastrado)}"` : ''} ${this.podeMarcar(iso) ? '' : 'disabled'}>${dia.getDate()}</button>`;
  }

  /** @returns {string} */
  html() {
    return `
        <div class="topo-escolha">
          <button type="button" class="btn secundario icone-btn" data-dias="mesAnterior" aria-label="Mês anterior">${desenharIcone('anterior')}</button>
          <strong>${MESES[this.mes.getMonth()]} de ${this.mes.getFullYear()}</strong>
          <button type="button" class="btn secundario icone-btn" data-dias="mesSeguinte" aria-label="Próximo mês">${desenharIcone('proximo')}</button>
        </div>
        <div class="grade-escolha" role="group" aria-label="Dias de ${MESES[this.mes.getMonth()]}">
          ${DIAS_DA_SEMANA.map((dia) => `<span class="sem" aria-hidden="true">${dia}</span>`).join('')}
          ${diasDaGrade(this.mes).map((dia) => this.botaoDoDia(dia)).join('')}
        </div>`;
  }

  /** @param {number} meses @returns {void} */
  mudarMes(meses) {
    this.mes = new Date(this.mes.getFullYear(), this.mes.getMonth() + meses, 1, 12);
  }

  /** @param {string} iso @param {boolean} periodo Shift: do último clicado até este @returns {void} */
  clicar(iso, periodo) {
    if (periodo && this.ultimoClicado && this.ultimoClicado !== iso) {
      this.marcarPeriodo(this.ultimoClicado, iso);
    } else if (this.marcados.has(iso)) {
      this.marcados.delete(iso);
    } else {
      this.marcados.add(iso);
    }
    this.ultimoClicado = iso;
  }

  /** @param {string} um @param {string} outro em qualquer ordem @returns {void} */
  marcarPeriodo(um, outro) {
    const [inicio, fim] = [um, outro].sort();
    for (let dia = inicio, passos = 0; dia <= fim && passos < MAXIMO_NO_PERIODO; dia = somarDias(dia, 1), passos += 1) {
      if (this.podeMarcar(dia)) this.marcados.add(dia);
    }
  }

  /** @returns {string[]} em ordem de data */
  diasMarcados() {
    return [...this.marcados].sort();
  }

  /** @returns {void} */
  limpar() {
    this.marcados.clear();
    this.ultimoClicado = null;
  }
}
