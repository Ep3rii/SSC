/** @import { FiltroDaAuditoria, ResultadoDaIntegridade } from '../../tipos-do-painel' */
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira, dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { inicioDoPeriodo } from './filtro-da-auditoria.js';
import { ACOES_DE_ALERTA, ROTULO_DA_ACAO, ROTULO_DA_CATEGORIA } from './rotulos-da-auditoria.js';

/**
 * @typedef {{ id: number, quando: string, usuario: string | null, acao: string, detalhe: string | null, ip: string | null, categoria: string }} RegistroNaTela
 * @typedef {{ itens: RegistroNaTela[], total: number, pagina: number, paginas: number, usuarios: string[],
 *   resumo: { total: number, logins: number, falhas: number, bloqueios: number, administrativas: number } }} PaginaDaAuditoria
 */

/** @param {ResultadoDaIntegridade | null} resultado @returns {string} */
export function faixaDaIntegridade(resultado) {
  if (!resultado) return '';
  const texto = resultado.integra
    ? `<strong>Trilha íntegra.</strong> ${resultado.verificados} registro(s) verificados: nenhum foi alterado ou removido.`
    : `<strong>Atenção: a trilha foi alterada.</strong> Problema no registro nº ${resultado.problema_id} (${escaparHtml(resultado.motivo)}). Preserve o servidor e os backups e veja docs/SEGURANCA.md.`;
  return `<div class="faixa-integridade ${resultado.integra ? 'ok' : 'problema'}" role="status">
      ${texto}
    </div>`;
}

/** @param {FiltroDaAuditoria} filtro @param {string[]} usuarios do período @returns {string} */
export function cartaoDosFiltros(filtro, usuarios) {
  const hoje = dataIsoLocal();
  /** @param {number} dias */
  const atalhoAtivo = (dias) => filtro.ate === hoje && filtro.de === inicioDoPeriodo(dias);
  const atalhos = [[1, 'Hoje'], [7, '7 dias'], [30, '30 dias']].map(([dias, texto]) => (
    `<button class="btn pequeno ${atalhoAtivo(Number(dias)) ? '' : 'secundario'}" data-acao="audPreset" data-dias="${dias}">${texto}</button>`)).join('');
  /** @param {string} valor */
  const marcado = (valor) => (filtro.usuario === valor ? 'selected' : '');
  return `<section class="cartao filtros-aud">
      <div class="atalhos-periodo" role="group" aria-label="Período rápido">
        ${atalhos}
      </div>
      <div class="grade-filtros">
        <label>De <input type="date" id="aud-de" value="${filtro.de}" max="${hoje}"></label>
        <label>Até <input type="date" id="aud-ate" value="${filtro.ate}" max="${hoje}"></label>
        <label>Usuário
          <select id="aud-usuario">
            <option value="">Todos</option>
            <option value="(sistema)" ${marcado('(sistema)')}>Sistema (automático)</option>
            ${usuarios.map((usuario) => `<option value="${escaparHtml(usuario)}" ${marcado(usuario)}>${escaparHtml(usuario)}</option>`).join('')}
          </select>
        </label>
        <label>Categoria
          <select id="aud-categoria">
            <option value="">Todas</option>
            ${Object.entries(ROTULO_DA_CATEGORIA).map(([chave, texto]) => `<option value="${chave}" ${filtro.categoria === chave ? 'selected' : ''}>${texto}</option>`).join('')}
          </select>
        </label>
        <label>Buscar <input type="search" id="aud-busca" value="${escaparHtml(filtro.q)}" placeholder="Senha, usuário, IP…" maxlength="100"></label>
      </div>
      ${filtro.usuario || filtro.categoria || filtro.q ? '<button class="btn link" data-acao="audLimpar">Limpar filtros</button>' : ''}
    </section>`;
}

/** @param {PaginaDaAuditoria['resumo']} resumo @returns {string} */
export function resumoDaAuditoria({ total, logins, falhas, bloqueios, administrativas }) {
  return `<div class="indicadores resumo-aud">
      <div class="indicador"><span>Registros</span><strong>${total}</strong></div>
      <div class="indicador"><span>Entradas no sistema</span><strong>${logins}</strong></div>
      <div class="indicador ${falhas ? 'alerta' : ''}"><span>Tentativas que falharam</span><strong>${falhas}</strong></div>
      <div class="indicador ${bloqueios ? 'alerta' : ''}"><span>Bloqueios</span><strong>${bloqueios}</strong></div>
      <div class="indicador"><span>Ações administrativas</span><strong>${administrativas}</strong></div>
    </div>`;
}

/** @param {RegistroNaTela} registro @returns {string} */
function linhaDoRegistro(registro) {
  const alerta = ACOES_DE_ALERTA.includes(registro.acao);
  const acao = escaparHtml(ROTULO_DA_ACAO[registro.acao] || registro.acao);
  return `
          <tr class="${alerta ? 'linha-alerta' : ''}">
            <td class="nowrap">${dataBrasileira(registro.quando)} <strong>${escaparHtml(registro.quando.slice(11, 19))}</strong></td>
            <td>${registro.usuario ? escaparHtml(registro.usuario) : '<span class="dica">sistema</span>'}</td>
            <td><span class="selo cat-${registro.categoria}">${ROTULO_DA_CATEGORIA[registro.categoria] || registro.categoria}</span></td>
            <td>${alerta ? `<span class="selo cancelada">${acao}</span>` : acao}</td>
            <td>${escaparHtml(registro.detalhe || '')}</td>
            <td class="dica">${escaparHtml(registro.ip || '')}</td>
          </tr>`;
}

/** @param {PaginaDaAuditoria} pagina @returns {string} */
export function tabelaDaAuditoria({ itens, total, pagina, paginas }) {
  if (!itens.length) return '<p class="vazio-msg">Nenhum registro com estes filtros.</p>';
  return `<div class="tabela-rolagem"><table class="tabela tabela-aud">
        <thead><tr><th>Data e hora</th><th>Usuário</th><th>Categoria</th><th>Ação</th><th>Detalhe</th><th>Endereço</th></tr></thead>
        <tbody>${itens.map(linhaDoRegistro).join('')}
        </tbody>
      </table></div>
      <div class="paginacao">
        <span class="dica">${total} registro(s) · página ${pagina} de ${paginas}</span>
        <span>
          <button class="btn pequeno secundario" data-acao="audPagina" data-delta="-1" ${pagina <= 1 ? 'disabled' : ''}>‹ Anteriores</button>
          <button class="btn pequeno secundario" data-acao="audPagina" data-delta="1" ${pagina >= paginas ? 'disabled' : ''}>Mais antigos ›</button>
        </span>
      </div>`;
}
