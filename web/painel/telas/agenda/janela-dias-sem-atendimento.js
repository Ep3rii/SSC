// Agenda › "Dias sem atendimento" (gerente e administrador): feriados e recessos. Cada ação vale na hora;
// o botão da janela só a fecha. Os feriados nacionais vêm calculados e a clínica revisa antes de salvar.
/** @import { ConsultaEmConflito, DiaSemAtendimento, FeriadoSugerido } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira, dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { comPlural } from '../../../shared/plural.js';
import { elemento } from '../../nucleo/elementos-da-pagina.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { listaDeConflitos } from './conflitos-da-agenda.js';

/** @param {DiaSemAtendimento} dia @returns {string} */
const quandoDoDia = ({ data, todo_ano: todoAno }) => (todoAno ? `${data.slice(8)}/${data.slice(5, 7)}, todo ano` : dataBrasileira(data));

/** @param {DiaSemAtendimento[]} dias @returns {string} */
function listaDeDias(dias) {
  if (!dias.length) return '<p class="dica">Nenhum dia cadastrado. Adicione os feriados nacionais e os da sua cidade.</p>';
  return `<ul class="lista-de-dias">${dias.map((dia) => `
        <li><span><strong>${escaparHtml(quandoDoDia(dia))}</strong> · ${escaparHtml(dia.descricao)}</span>
          <button type="button" class="btn link perigo-texto pequeno" data-dias="remover" data-id="${dia.id}"
            aria-label="Remover ${escaparHtml(dia.descricao)}">Remover</button></li>`).join('')}
      </ul>`;
}

/** @param {ConsultaEmConflito[]} conflitos @returns {string} */
const avisoDeConflitos = (conflitos) => (conflitos.length ? `
      <div class="aviso-tema" role="note"><p>${comPlural(conflitos.length, 'consulta já marcada cai', 'consultas já marcadas caem')} em dia sem atendimento.
        Elas continuam na agenda: avise os pacientes e remarque.</p>${listaDeConflitos(conflitos)}</div>` : '');

/** @param {DiaSemAtendimento[]} dias @param {ConsultaEmConflito[]} conflitos @returns {string} */
function vistaDaLista(dias, conflitos) {
  const ano = Number(dataIsoLocal().slice(0, 4));
  return `
      ${avisoDeConflitos(conflitos)}
      <div class="novo-dia grade formulario">
        <label>Data <input type="date" name="dia_data"></label>
        <label>Descrição <input name="dia_descricao" maxlength="80" placeholder="Ex.: Aniversário da cidade"></label>
      </div>
      <div class="acoes-do-novo-dia">
        <label class="linha-check"><input type="checkbox" name="dia_todo_ano"> Repete todo ano</label>
        <button type="button" class="btn" data-dias="adicionar">Adicionar</button>
      </div>
      <div class="acoes-dos-feriados">
        ${[ano, ano + 1].map((cada) => `<button type="button" class="btn secundario" data-dias="sugerirFeriados" data-ano="${cada}">Adicionar feriados nacionais de ${cada}</button>`).join('')}
      </div>
      ${listaDeDias(dias)}`;
}

/** @param {FeriadoSugerido[]} feriados @param {number} ano @returns {string} */
function vistaDosFeriados(feriados, ano) {
  const itens = feriados.map(({ data, descricao, todo_ano: todoAno, ja_cadastrado: jaCadastrado }, posicao) => `
        <li><label class="linha-check"><input type="checkbox" name="feriado_${posicao}" ${jaCadastrado ? 'checked disabled' : 'checked'}>
          <span><strong>${escaparHtml(dataBrasileira(data))}</strong> · ${escaparHtml(descricao)}${todoAno ? ' <span class="dica">(todo ano)</span>' : ''}
          ${jaCadastrado ? '<span class="dica">já cadastrado</span>' : ''}</span></label></li>`).join('');
  return `
      <p>Feriados nacionais de ${ano}. Desmarque os dias em que a clínica atende. Os estaduais e municipais você adiciona à mão.</p>
      <ul class="lista-de-feriados">${itens}</ul>
      <div class="acoes-dos-feriados">
        <button type="button" class="btn" data-dias="salvarFeriados">Salvar os marcados</button>
        <button type="button" class="btn secundario" data-dias="voltar">Voltar</button>
      </div>`;
}

/** A janela troca de conteúdo entre a lista e a sugestão de feriados, sem fechar. */
class JanelaDosDiasSemAtendimento {
  constructor() {
    /** @type {FeriadoSugerido[]} */
    this.feriados = [];
  }

  /** @returns {HTMLElement} */
  get conteudo() {
    return elemento('#modal .dias-sem-atendimento');
  }

  /** @param {ConsultaEmConflito[]} [conflitos] @returns {Promise<void>} */
  async mostrarLista(conflitos = []) {
    /** @type {DiaSemAtendimento[]} */
    const dias = await chamarApi('/dias-sem-atendimento');
    this.conteudo.innerHTML = vistaDaLista(dias, conflitos);
  }

  /** @returns {Promise<void>} */
  async adicionar() {
    const valor = (/** @type {string} */ nome) => /** @type {HTMLInputElement} */ (this.conteudo.querySelector(`[name=${nome}]`));
    const corpo = { data: valor('dia_data').value, descricao: valor('dia_descricao').value, todo_ano: valor('dia_todo_ano').checked };
    /** @type {{ conflitos: ConsultaEmConflito[] }} */
    const { conflitos } = await chamarApi('/dias-sem-atendimento', { metodo: 'POST', corpo });
    mostrarAviso(`Dia sem atendimento cadastrado: ${corpo.descricao.trim()}.`, 'ok');
    await this.mostrarLista(conflitos);
  }

  /** @param {number} ano @returns {Promise<void>} */
  async sugerirFeriados(ano) {
    this.feriados = await chamarApi(`/dias-sem-atendimento/feriados-nacionais?ano=${ano}`);
    this.conteudo.innerHTML = vistaDosFeriados(this.feriados, ano);
  }

  /** @returns {Promise<void>} */
  async salvarFeriados() {
    const marcados = this.feriados.filter((feriado, posicao) => {
      const caixa = /** @type {HTMLInputElement} */ (this.conteudo.querySelector(`[name=feriado_${posicao}]`));
      return caixa.checked && !caixa.disabled;
    });
    if (!marcados.length) throw new Error('Nenhum feriado novo marcado.');
    /** @type {{ criados: DiaSemAtendimento[], conflitos: ConsultaEmConflito[] }} */
    const { criados, conflitos } = await chamarApi('/dias-sem-atendimento/lote', { metodo: 'POST', corpo: { dias: marcados } });
    mostrarAviso(`${comPlural(criados.length, 'dia cadastrado', 'dias cadastrados')} como sem atendimento.`, 'ok');
    await this.mostrarLista(conflitos);
  }

  /** @param {string} id @returns {Promise<void>} */
  async remover(id) {
    await chamarApi(`/dias-sem-atendimento/${id}`, { metodo: 'DELETE' });
    mostrarAviso('Dia removido: a agenda volta a oferecer horários nele.', 'ok');
    await this.mostrarLista();
  }

  /** @param {HTMLElement} botao @returns {Promise<void>} */
  agir(botao) {
    const { dias: acao, id = '', ano = '' } = botao.dataset;
    /** @type {Record<string, () => Promise<void>>} */
    const acoes = {
      adicionar: () => this.adicionar(), sugerirFeriados: () => this.sugerirFeriados(Number(ano)),
      salvarFeriados: () => this.salvarFeriados(), voltar: () => this.mostrarLista(), remover: () => this.remover(id),
    };
    return acoes[acao ?? '']?.() ?? Promise.resolve();
  }
}

/** @returns {void} */
export function abrirDiasSemAtendimento() {
  const janela = new JanelaDosDiasSemAtendimento();
  abrirJanela({
    titulo: 'Dias sem atendimento', ok: 'Fechar', semCancelar: true, largo: true,
    corpo: '<div class="dias-sem-atendimento"><p class="dica">Lendo os dias…</p></div>',
    aoConfirmar: async () => {},
  });
  // no conteúdo, recriado a cada abertura: os ouvintes não se acumulam
  const corpo = janela.conteudo;
  corpo.addEventListener('click', (evento) => {
    const botao = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('[data-dias]'));
    if (botao) executarComTratamento(() => janela.agir(botao));
  });
  // Enter na descrição adiciona o dia, em vez de fechar a janela
  corpo.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Enter' || !(/** @type {HTMLElement} */ (evento.target).closest('.novo-dia'))) return;
    evento.preventDefault();
    executarComTratamento(() => janela.adicionar());
  });
  executarComTratamento(() => janela.mostrarLista());
}
