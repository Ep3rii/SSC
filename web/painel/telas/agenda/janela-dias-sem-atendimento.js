// Agenda › "Dias sem atendimento" (gerente e administrador): feriados e recessos. À esquerda, o calendário para
// marcar vários dias de uma vez; à direita, os cadastrados, para remover um ou vários. Cada ação vale na hora.
/** @import { ConsultaEmConflito, DiaSemAtendimento, FeriadoSugerido } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { comPlural } from '../../../shared/plural.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { listaDeConflitos } from './conflitos-da-agenda.js';
import { EscolhaDeDias } from './escolha-de-dias.js';
import { listaDosCadastrados } from './lista-de-dias-sem-atendimento.js';

/** @param {ConsultaEmConflito[]} conflitos @returns {string} */
const avisoDeConflitos = (conflitos) => (conflitos.length ? `
      <div class="aviso-tema" role="note"><p>${comPlural(conflitos.length, 'consulta já marcada cai', 'consultas já marcadas caem')} em dia sem atendimento.
        Elas continuam na agenda: avise os pacientes e remarque.</p>${listaDeConflitos(conflitos)}</div>` : '');

/** @param {number} quantos @returns {string} */
const textoDoAdicionar = (quantos) => (quantos ? `Adicionar ${comPlural(quantos, 'dia', 'dias')}` : 'Adicionar');

/** @param {FeriadoSugerido[]} feriados @returns {string} */
function vistaDosFeriados(feriados) {
  const itens = feriados.map(({ data, descricao, ja_cadastrado: jaCadastrado }, posicao) => `
        <li><label class="linha-check"><input type="checkbox" name="feriado_${posicao}" ${jaCadastrado ? 'checked disabled' : 'checked'}>
          <span><strong>${data.slice(8)}/${data.slice(5, 7)}</strong> · ${escaparHtml(descricao)}${jaCadastrado ? ' <span class="dica">já cadastrado</span>' : ''}</span></label></li>`).join('');
  return `
      <p>Feriados nacionais de data fixa: entram como "todo ano". Desmarque os dias em que a clínica atende.</p>
      <p class="dica">Carnaval, Sexta-feira Santa e Corpus Christi mudam de data a cada ano: marque-os no calendário, como os feriados da sua cidade.</p>
      <ul class="lista-de-feriados">${itens}</ul>
      <div class="acoes-dos-feriados">
        <button type="button" class="btn" data-dias="salvarFeriados">Salvar os marcados</button>
        <button type="button" class="btn secundario" data-dias="voltar">Voltar</button>
      </div>`;
}

/** A janela troca de conteúdo entre os dias e a sugestão de feriados, sem fechar. */
class JanelaDosDiasSemAtendimento {
  /** @param {HTMLElement} conteudo */
  constructor(conteudo) {
    this.conteudo = conteudo;
    this.escolha = new EscolhaDeDias();
    /** @type {FeriadoSugerido[]} */
    this.feriados = [];
  }

  /** @param {string} seletor @returns {HTMLElement} */
  parte(seletor) {
    return /** @type {HTMLElement} */ (this.conteudo.querySelector(seletor));
  }

  /** @param {ConsultaEmConflito[]} [conflitos] @returns {Promise<void>} */
  async mostrarDias(conflitos = []) {
    this.escolha.cadastrados = /** @type {DiaSemAtendimento[]} */ (await chamarApi('/dias-sem-atendimento'));
    this.conteudo.innerHTML = `
      ${avisoDeConflitos(conflitos)}
      <div class="colunas-dos-dias">
        <section class="dias-novos" aria-label="Adicionar dias">
          <div class="escolha-de-dias">${this.escolha.html()}</div>
          <p class="dica">Clique nos dias. Shift+clique marca um período (ex.: um recesso).</p>
          <label>Descrição <input name="dia_descricao" maxlength="80" placeholder="Ex.: Recesso, aniversário da cidade"></label>
          <label class="linha-check"><input type="checkbox" name="dia_todo_ano"> Repete todo ano</label>
          <button type="button" class="btn" data-dias="adicionar" disabled>Adicionar</button>
          <button type="button" class="btn secundario" data-dias="sugerirFeriados">Adicionar feriados nacionais de data fixa</button>
        </section>
        <section class="dias-cadastrados" aria-label="Dias cadastrados">${listaDosCadastrados(this.escolha.cadastrados, dataIsoLocal())}</section>
      </div>`;
  }

  /** Só o calendário e o botão mudam: a descrição digitada continua. @returns {void} */
  redesenharEscolha() {
    this.parte('.escolha-de-dias').innerHTML = this.escolha.html();
    const botao = /** @type {HTMLButtonElement} */ (this.parte('[data-dias="adicionar"]'));
    const quantos = this.escolha.marcados.size;
    botao.textContent = textoDoAdicionar(quantos);
    botao.disabled = !quantos;
  }

  /** @returns {Promise<void>} */
  async adicionar() {
    const descricao = /** @type {HTMLInputElement} */ (this.parte('[name=dia_descricao]')).value;
    const todoAno = /** @type {HTMLInputElement} */ (this.parte('[name=dia_todo_ano]')).checked;
    if (!descricao.trim()) throw new Error('Informe a descrição (ex.: Recesso).');
    const dias = this.escolha.diasMarcados().map((data) => ({ data, descricao, todo_ano: todoAno }));
    /** @type {{ criados: DiaSemAtendimento[], conflitos: ConsultaEmConflito[] }} */
    const { criados, conflitos } = await chamarApi('/dias-sem-atendimento/lote', { metodo: 'POST', corpo: { dias } });
    mostrarAviso(`${comPlural(criados.length, 'dia cadastrado', 'dias cadastrados')}: ${descricao.trim()}.`, 'ok');
    this.escolha.limpar();
    await this.mostrarDias(conflitos);
  }

  /** @returns {Promise<void>} */
  async sugerirFeriados() {
    this.feriados = await chamarApi('/dias-sem-atendimento/feriados-nacionais');
    this.conteudo.innerHTML = vistaDosFeriados(this.feriados);
  }

  /** @returns {Promise<void>} */
  async salvarFeriados() {
    const marcados = this.feriados.filter((feriado, posicao) => {
      const caixa = /** @type {HTMLInputElement} */ (this.parte(`[name=feriado_${posicao}]`));
      return caixa.checked && !caixa.disabled;
    });
    if (!marcados.length) throw new Error('Nenhum feriado novo marcado.');
    /** @type {{ criados: DiaSemAtendimento[], conflitos: ConsultaEmConflito[] }} */
    const { criados, conflitos } = await chamarApi('/dias-sem-atendimento/lote', { metodo: 'POST', corpo: { dias: marcados } });
    mostrarAviso(`${comPlural(criados.length, 'feriado cadastrado', 'feriados cadastrados')}.`, 'ok');
    await this.mostrarDias(conflitos);
  }

  /** @param {number[]} ids @returns {Promise<void>} */
  async remover(ids) {
    if (!ids.length) return;
    // dentro da janela dos feriados: a confirmação do navegador (a janela do painel é uma só); também para um dia só
    const pergunta = ids.length > 1 ? `Remover ${ids.length} dias sem atendimento? A agenda volta a oferecer horários neles.`
      : 'Remover este dia sem atendimento? A agenda volta a oferecer horários nele.';
    if (!window.confirm(pergunta)) return;
    await chamarApi('/dias-sem-atendimento/remover', { metodo: 'POST', corpo: { ids } });
    mostrarAviso(ids.length === 1 ? 'Dia removido: a agenda volta a oferecer horários nele.' : `${ids.length} dias removidos.`, 'ok');
    await this.mostrarDias();
  }

  /** @returns {number[]} */
  selecionados() {
    return [...this.conteudo.querySelectorAll('.lista-de-dias input[name=dia_sel]:checked')]
      .map((caixa) => Number(/** @type {HTMLElement} */ (caixa.closest('li')).dataset.id));
  }

  /** O botão de remover em lote mostra quantos estão marcados. @returns {void} */
  atualizarSelecao() {
    const caixas = /** @type {HTMLInputElement[]} */ ([...this.conteudo.querySelectorAll('.lista-de-dias input[name=dia_sel]')]);
    const quantos = caixas.filter((caixa) => caixa.checked).length;
    const botao = /** @type {HTMLButtonElement | null} */ (this.conteudo.querySelector('[data-dias="removerSelecionados"]'));
    if (botao) {
      botao.textContent = `Remover selecionados (${quantos})`;
      botao.disabled = !quantos;
    }
    const todos = /** @type {HTMLInputElement | null} */ (this.conteudo.querySelector('[name=selecionar_todos]'));
    if (todos) todos.checked = quantos > 0 && quantos === caixas.length;
  }

  /** @param {(caixa: HTMLInputElement) => boolean} criterio @returns {void} */
  selecionar(criterio) {
    this.conteudo.querySelectorAll('.lista-de-dias input[name=dia_sel]').forEach((caixa) => {
      const marcar = /** @type {HTMLInputElement} */ (caixa);
      marcar.checked = criterio(marcar);
    });
    this.atualizarSelecao();
  }

  /** @param {HTMLElement} botao @param {MouseEvent} evento @returns {Promise<void>} */
  agir(botao, evento) {
    const { dias: acao, dia = '' } = botao.dataset;
    const idDaLinha = Number(/** @type {HTMLElement | null} */ (botao.closest('li'))?.dataset.id);
    /** @type {Record<string, () => Promise<void> | void>} */
    const acoes = {
      mesAnterior: () => { this.escolha.mudarMes(-1); this.redesenharEscolha(); },
      mesSeguinte: () => { this.escolha.mudarMes(1); this.redesenharEscolha(); },
      dia: () => { this.escolha.clicar(dia, evento.shiftKey); this.redesenharEscolha(); },
      adicionar: () => this.adicionar(), sugerirFeriados: () => this.sugerirFeriados(), salvarFeriados: () => this.salvarFeriados(),
      voltar: () => this.mostrarDias(), remover: () => this.remover([idDaLinha]), removerSelecionados: () => this.remover(this.selecionados()),
      selecionarPassados: () => this.selecionar((caixa) => caixa.dataset.passou === 'sim'),
    };
    return Promise.resolve(acoes[botao.dataset.dia ? 'dia' : acao ?? '']?.());
  }
}

/** @returns {void} */
export function abrirDiasSemAtendimento() {
  abrirJanela({
    titulo: 'Dias sem atendimento', ok: 'Fechar', semCancelar: true, largo: true,
    corpo: '<div class="dias-sem-atendimento"><p class="dica">Lendo os dias…</p></div>',
    aoConfirmar: async () => {},
  });
  // no conteúdo, recriado a cada abertura: os ouvintes não se acumulam
  const conteudo = /** @type {HTMLElement} */ (document.querySelector('#modal .dias-sem-atendimento'));
  const janela = new JanelaDosDiasSemAtendimento(conteudo);
  conteudo.addEventListener('click', (evento) => {
    const botao = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('[data-dias], [data-dia]'));
    if (botao) executarComTratamento(() => janela.agir(botao, evento));
  });
  conteudo.addEventListener('change', (evento) => {
    const caixa = /** @type {HTMLInputElement} */ (evento.target);
    if (caixa.name === 'selecionar_todos') janela.selecionar(() => caixa.checked);
    else if (caixa.name === 'dia_sel') janela.atualizarSelecao();
  });
  // Enter na descrição adiciona os dias marcados, em vez de fechar a janela
  conteudo.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Enter' || /** @type {HTMLInputElement} */ (evento.target).name !== 'dia_descricao') return;
    evento.preventDefault();
    if (janela.escolha.marcados.size) executarComTratamento(() => janela.adicionar());
  });
  executarComTratamento(() => janela.mostrarDias());
}
