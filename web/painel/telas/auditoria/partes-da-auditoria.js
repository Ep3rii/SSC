/** @import { FiltroDaAuditoria, ResultadoDaIntegridade } from '../../tipos-do-painel' */
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira, dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { ATALHOS_DO_RELATORIO, atalhoDoPeriodo } from '../../nucleo/periodos.js';
import { ACOES_COM_CONFIGURACOES, ACOES_DE_ALERTA, ROTULO_DA_ACAO, ROTULO_DA_CATEGORIA, ROTULO_DA_CONFIGURACAO } from './rotulos-da-auditoria.js';
import { comPlural } from '../../../shared/plural.js';

/**
 * @typedef {{ id: number, quando: string, usuario: string | null, acao: string, detalhe: string | null, ip: string | null, categoria: string }} RegistroNaTela
 * @typedef {{ itens: RegistroNaTela[], total: number, pagina: number, paginas: number, usuarios: string[],
 *   resumo: { total: number, logins: number, falhas: number, bloqueios: number, administrativas: number }, primeiro: string | null }} PaginaDaAuditoria
 */

/** @param {ResultadoDaIntegridade | null} resultado @returns {string} */
export function faixaDaIntegridade(resultado) {
  if (!resultado) return '';
  const texto = resultado.integra
    ? `<strong>Trilha íntegra.</strong> ${comPlural(resultado.verificados, 'registro verificado', 'registros verificados')}: nenhum foi alterado ou removido.`
    : `<strong>Atenção: a trilha foi alterada.</strong> Problema no registro nº ${resultado.problema_id} (${escaparHtml(resultado.motivo)}). Preserve o servidor e os backups e veja docs/SEGURANCA.md.`;
  return `<div class="faixa-integridade ${resultado.integra ? 'ok' : 'problema'}" role="status">
      ${texto}
    </div>`;
}

/**
 * O atalho que corresponde ao período: os dos Relatórios e "Todo o histórico" (do primeiro registro até hoje).
 * @param {FiltroDaAuditoria} filtro @param {string | null} primeiro @returns {string}
 */
function atalhoDaAuditoria(filtro, primeiro) {
  if (primeiro && filtro.de === primeiro && filtro.ate === dataIsoLocal()) return 'tudo';
  return atalhoDoPeriodo(filtro);
}

/** @param {FiltroDaAuditoria} filtro @param {string[]} usuarios do período @param {string | null} primeiro o dia do registro mais antigo @returns {string} */
export function cartaoDosFiltros(filtro, usuarios, primeiro) {
  const hoje = dataIsoLocal();
  const atalho = atalhoDaAuditoria(filtro, primeiro);
  const periodos = [...ATALHOS_DO_RELATORIO, ['tudo', 'Todo o histórico'], ['personalizado', 'Personalizado']]
    .map(([valor, texto]) => `<option value="${valor}" ${valor === atalho ? 'selected' : ''}>${texto}</option>`).join('');
  /** @param {string} valor */
  const marcado = (valor) => (filtro.usuario === valor ? 'selected' : '');
  return `<section class="cartao filtros-aud">
      <div class="grade-filtros">
        <label>Período <select id="aud-periodo" data-primeiro="${primeiro ?? ''}">${periodos}</select></label>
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

/** Detalhe legível: chaves de configuração viram nomes ("nome_clinica" → "Nome da clínica"). @param {RegistroNaTela} registro @returns {string} */
function detalheNaTela({ acao, detalhe }) {
  if (!detalhe || !ACOES_COM_CONFIGURACOES.includes(acao)) return detalhe ?? '';
  return detalhe.split(', ').map((chave) => ROTULO_DA_CONFIGURACAO[chave] ?? chave).join(', ');
}

/** @param {RegistroNaTela} registro @returns {string} */
function linhaDoRegistro(registro) {
  const alerta = ACOES_DE_ALERTA.includes(registro.acao);
  const acao = escaparHtml(ROTULO_DA_ACAO[registro.acao] || registro.acao);
  return `
          <tr class="${alerta ? 'linha-alerta' : ''}">
            <td class="nowrap">${dataBrasileira(registro.quando)} <strong>${escaparHtml(registro.quando.slice(11, 19))}</strong></td>
            <td>${registro.usuario ? escaparHtml(registro.usuario) : `<span class="dica">${alerta ? '—' : 'sistema'}</span>`}</td>
            <td><span class="selo cat-${registro.categoria}">${ROTULO_DA_CATEGORIA[registro.categoria] || registro.categoria}</span></td>
            <td>${alerta ? `<strong class="acao-alerta">${acao}</strong>` : acao}</td>
            <td>${escaparHtml(detalheNaTela(registro))}</td>
            <td class="celula-ip">${registro.ip ? escaparHtml(registro.ip) : '<span class="dica">—</span>'}</td>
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
        <span class="dica">${comPlural(total, 'registro', 'registros')} · página ${pagina} de ${paginas}</span>
        <span>
          <button class="btn pequeno secundario" data-acao="audPagina" data-delta="-1" ${pagina <= 1 ? 'disabled' : ''}>‹ Mais recentes</button>
          <button class="btn pequeno secundario" data-acao="audPagina" data-delta="1" ${pagina >= paginas ? 'disabled' : ''}>Mais antigos ›</button>
        </span>
      </div>`;
}
