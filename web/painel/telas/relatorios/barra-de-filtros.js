// Relatórios: o período e os filtros numa barra só, fixa no topo ao rolar (no computador). Vale para os números,
// a planilha, o CSV e a impressão (que mostra os filtros no subtítulo).
import { escaparHtml } from '../../../shared/escapar-html.js';
import { campoDoEvento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { agoraDasSenhas, hojeDasSenhas } from '../../nucleo/dia-das-senhas.js';
import { ATALHOS_COM_HISTORICO, atalhoComHistorico, periodoDoSeletor } from '../../nucleo/periodos.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { motivoSemProfissional } from './regras-dos-filtros.js';

/** @typedef {{ id: number, nome: string }} OpcaoDoFiltro */
/**
 * @typedef {{ tipos: (OpcaoDoFiltro & { letra?: string })[], locais: (OpcaoDoFiltro & { tipo?: string })[], atendentes: OpcaoDoFiltro[],
 *   profissionais: OpcaoDoFiltro[] }} OpcoesDosFiltros
 */
/** @typedef {'fila' | 'tipo_id' | 'local_id' | 'usuario_id' | 'profissional_id'} ChaveDoFiltro */

const FILAS = [['recepcao', 'Recepção'], ['consultorio', 'Consultório']];

/**
 * @param {string} nome @param {string} rotulo @param {string} todos @param {[string | number, string][]} opcoes
 * @param {string | null} [bloqueio] o motivo de o filtro não valer agora (fica desabilitado, com a explicação)
 * @returns {string}
 */
function seletor(nome, rotulo, todos, opcoes, bloqueio = null) {
  const atual = bloqueio ? '' : estadoDoPainel.filtrosDoRelatorio[/** @type {ChaveDoFiltro} */ (nome)];
  const itens = opcoes.map(([valor, texto]) => `<option value="${valor}" ${String(valor) === atual ? 'selected' : ''}>${escaparHtml(texto)}</option>`).join('');
  return `<label class="filtro${atual ? ' ativo' : ''}${bloqueio ? ' bloqueado' : ''}"${bloqueio ? ` title="${escaparHtml(bloqueio)}"` : ''}>${rotulo}
          <select data-filtro="${nome}" aria-label="Filtrar por ${rotulo.toLowerCase()}" ${bloqueio ? 'disabled' : ''}><option value="">${bloqueio ? 'Não se aplica' : todos}</option>${itens}</select>
          ${bloqueio ? `<small class="dica">${escaparHtml(bloqueio)}</small>` : ''}</label>`;
}

/** @returns {number} quantos filtros estão escolhidos */
export const filtrosAtivos = () => Object.values(estadoDoPainel.filtrosDoRelatorio).filter(Boolean).length;

/** @returns {string} ?de=…&ate=…&fila=… para a API e as exportações */
export function consultaDoRelatorio() {
  const { de, ate } = estadoDoPainel.periodoDoRelatorio;
  const filtros = Object.entries(estadoDoPainel.filtrosDoRelatorio).filter(([, valor]) => valor).map(([chave, valor]) => `&${chave}=${encodeURIComponent(valor)}`);
  return `?de=${de}&ate=${ate}${filtros.join('')}`;
}

/** Para o subtítulo (e a impressão): ex. "Recepção · Guichê 1". @param {OpcoesDosFiltros} opcoes @returns {string} */
export function textoDosFiltros(opcoes) {
  const { fila, tipo_id: tipo, local_id: local, usuario_id: usuario, profissional_id: profissional } = estadoDoPainel.filtrosDoRelatorio;
  /** @param {OpcaoDoFiltro[]} lista @param {string} id */
  const nome = (lista, id) => lista.find((opcao) => String(opcao.id) === id)?.nome;
  return [FILAS.find(([valor]) => valor === fila)?.[1], tipo && nome(opcoes.tipos, tipo), local && nome(opcoes.locais, local),
    usuario && `Atendente: ${nome(opcoes.atendentes, usuario)}`, profissional && nome(opcoes.profissionais, profissional)].filter(Boolean).join(' · ');
}

/** Os locais da última barra desenhada: dizem se o escolhido é guichê. @type {(OpcaoDoFiltro & { tipo?: string })[]} */
let locaisDaBarra = [];

/**
 * @param {OpcoesDosFiltros} opcoes
 * @param {string | null} primeiroDia o dia da senha ou consulta mais antiga: o início de "Todo o histórico"
 * @returns {string}
 */
export function barraDeFiltros(opcoes, primeiroDia) {
  locaisDaBarra = opcoes.locais;
  const periodo = estadoDoPainel.periodoDoRelatorio;
  const atalho = atalhoComHistorico(periodo, primeiroDia, agoraDasSenhas());
  const hoje = hojeDasSenhas();
  const atalhos = ATALHOS_COM_HISTORICO
    .map(([valor, texto]) => `<option value="${valor}" ${valor === atalho ? 'selected' : ''}>${texto}</option>`).join('');
  const ativos = filtrosAtivos();
  /** @param {OpcaoDoFiltro[]} lista @returns {[number, string][]} */
  const pares = (lista) => lista.map(({ id, nome }) => [id, nome]);
  return `<section class="cartao barra-do-relatorio" aria-label="Período e filtros do relatório">
      <div class="periodo-do-relatorio">
        <label>Período <select id="rel-periodo" data-primeiro="${primeiroDia ?? ''}">${atalhos}</select></label>
        <label>De <input type="date" id="rel-de" value="${periodo.de}" max="${hoje}"></label>
        <label>Até <input type="date" id="rel-ate" value="${periodo.ate}" max="${hoje}"></label>
      </div>
      <div class="filtros-do-relatorio">
        ${seletor('fila', 'Fila', 'Todas', /** @type {[string, string][]} */ (FILAS))}
        ${seletor('tipo_id', 'Tipo de senha', 'Todos', opcoes.tipos.map(({ id, nome, letra }) => [id, letra ? `${letra} · ${nome}` : nome]))}
        ${seletor('local_id', 'Guichê ou consultório', 'Todos', pares(opcoes.locais))}
        ${seletor('usuario_id', 'Atendente', 'Todos', pares(opcoes.atendentes))}
        ${seletor('profissional_id', 'Profissional', 'Todos', pares(opcoes.profissionais), motivoSemProfissional(estadoDoPainel.filtrosDoRelatorio, opcoes.locais))}
        ${ativos ? `<button type="button" class="btn link pequeno limpar-filtros" data-acao="relLimparFiltros">Limpar filtros (${ativos})</button>` : ''}
      </div>
    </section>`;
}

/** Período escolhido no seletor, nas datas, ou um filtro trocado: redesenha com os números novos. @param {HTMLElement} area @returns {void} */
export function ligarBarraDeFiltros(area) {
  area.querySelector('#rel-periodo')?.addEventListener('change', (evento) => {
    const seletorDoPeriodo = /** @type {HTMLSelectElement} */ (evento.target);
    if (seletorDoPeriodo.value === 'personalizado') return;
    estadoDoPainel.periodoDoRelatorio = periodoDoSeletor(seletorDoPeriodo.value, seletorDoPeriodo.dataset.primeiro || null, agoraDasSenhas());
    renderizar();
  });
  for (const [id, campo] of /** @type {const} */ ([['#rel-de', 'de'], ['#rel-ate', 'ate']])) {
    area.querySelector(id)?.addEventListener('change', (evento) => {
      const valor = campoDoEvento(evento.target).value || hojeDasSenhas();
      const novo = { ...estadoDoPainel.periodoDoRelatorio, [campo]: valor };
      // datas invertidas: a outra ponta acompanha a que acabou de mudar
      if (novo.de > novo.ate) Object.assign(novo, campo === 'de' ? { ate: valor } : { de: valor });
      estadoDoPainel.periodoDoRelatorio = novo;
      renderizar();
    });
  }
  area.querySelectorAll('[data-filtro]').forEach((campo) => campo.addEventListener('change', (evento) => {
    const seletorDoFiltro = /** @type {HTMLSelectElement} */ (evento.target);
    const filtros = { ...estadoDoPainel.filtrosDoRelatorio, [seletorDoFiltro.dataset.filtro ?? '']: seletorDoFiltro.value };
    // recepção, guichê ou tipo de senha: o profissional escolhido antes deixa de valer (e não fica escondido no filtro)
    if (motivoSemProfissional(filtros, locaisDaBarra)) filtros.profissional_id = '';
    estadoDoPainel.filtrosDoRelatorio = filtros;
    renderizar();
  }));
}
