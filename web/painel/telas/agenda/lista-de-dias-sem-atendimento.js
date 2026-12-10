// Os dias sem atendimento cadastrados, agrupados ("todo ano" e cada ano), com caixas para remover vários de uma vez.
/** @import { DiaSemAtendimento } from '../../tipos-do-painel' */
import { DIAS_DA_SEMANA, deIso } from '../../componentes/datas-iso.js';
import { escaparHtml } from '../../../shared/escapar-html.js';

/** @param {DiaSemAtendimento} dia @param {string} hoje @returns {string} */
function linhaDoDia({ id, data, descricao, todo_ano: todoAno }, hoje) {
  const passou = !todoAno && data < hoje;
  const semana = DIAS_DA_SEMANA[/** @type {Date} */ (deIso(data)).getDay()];
  const quando = todoAno ? `${data.slice(8)}/${data.slice(5, 7)}` : `${semana}, ${data.slice(8)}/${data.slice(5, 7)}`;
  return `
          <li data-id="${id}" class="${passou ? 'passou' : ''}">
            <label class="linha-check"><input type="checkbox" name="dia_sel" data-passou="${passou ? 'sim' : 'nao'}">
              <span><strong>${quando}</strong> ${escaparHtml(descricao)}${passou ? ' <span class="dica">já passou</span>' : ''}</span></label>
            <button type="button" class="btn-remover-dia" data-dias="remover" aria-label="Remover ${escaparHtml(descricao)} (${quando})" title="Remover">×</button>
          </li>`;
}

/** @param {DiaSemAtendimento[]} dias @returns {[string, DiaSemAtendimento[]][]} "Todo ano" primeiro, depois cada ano */
function grupos(dias) {
  /** @type {Map<string, DiaSemAtendimento[]>} */
  const porGrupo = new Map();
  for (const dia of dias) {
    const grupo = dia.todo_ano ? 'Todo ano' : dia.data.slice(0, 4);
    porGrupo.set(grupo, [...(porGrupo.get(grupo) ?? []), dia]);
  }
  return [...porGrupo.entries()].sort(([um], [outro]) => (um === 'Todo ano' ? -1 : outro === 'Todo ano' ? 1 : um.localeCompare(outro)));
}

/** @param {DiaSemAtendimento[]} dias @param {string} hoje @returns {string} */
export function listaDosCadastrados(dias, hoje) {
  const titulo = `<h3>Cadastrados <span class="contador">${dias.length}</span></h3>`;
  if (!dias.length) return `${titulo}<p class="dica">Nenhum dia cadastrado. Marque os dias no calendário ou adicione os feriados nacionais.</p>`;
  const passados = dias.some(({ data, todo_ano: todoAno }) => !todoAno && data < hoje);
  return `${titulo}
        <div class="selecao-dos-dias">
          <label class="linha-check"><input type="checkbox" name="selecionar_todos"> Selecionar todos</label>
          ${passados ? '<button type="button" class="btn link pequeno" data-dias="selecionarPassados">Selecionar os que já passaram</button>' : ''}
          <button type="button" class="btn perigo pequeno" data-dias="removerSelecionados" disabled>Remover selecionados (0)</button>
        </div>
        <div class="grupos-de-dias">${grupos(dias).map(([grupo, doGrupo]) => `
          <h4>${grupo}</h4>
          <ul class="lista-de-dias">${doGrupo.map((dia) => linhaDoDia(dia, hoje)).join('')}</ul>`).join('')}
        </div>`;
}
