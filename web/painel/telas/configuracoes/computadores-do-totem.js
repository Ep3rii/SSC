// Configurações › Impressoras do totem: os computadores do totem com o programa "SSC Impressão do Totem" e os tablets
// com o app "SSC Totem". Cada um aparece sozinho depois de instalado e só recebe senhas depois de aprovado aqui.
/** @import { ProgramaDeImpressao } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { comPlural } from '../../../shared/plural.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { abrirImpressoraDoComputador } from './janela-da-impressora-do-computador.js';

/** @type {Record<string, string>} */
const NOMES_DOS_SISTEMAS = { windows: 'Windows', linux: 'Linux', android: 'Android' };

/** O tablet mostra a versão do app; o computador, a do programa. @param {ProgramaDeImpressao} programa @returns {string} */
const versaoDoPrograma = ({ sistema, versao }) => (versao ? ` · ${sistema === 'android' ? 'app' : 'programa'} ${escaparHtml(versao)}` : '');

/** @param {ProgramaDeImpressao} programa @returns {string} */
function seloDoComputador(programa) {
  if (!programa.aprovado) return '<span class="selo ausente">Aguardando aprovação</span>';
  return programa.conectado ? '<span class="selo no-ar">Conectado</span>' : '<span class="selo cancelado">Desconectado</span>';
}

/** Antes de aprovar, confira se o endereço é o do computador do totem. @param {ProgramaDeImpressao} programa @returns {string} */
const ipDoPrograma = ({ ip }) => (ip ? ` · ${escaparHtml(ip.replace(/^::ffff:/, ''))}` : '');

/**
 * Programa e app a partir da 2.42 falam com o servidor por HTTPS, com o certificado da clínica fixado. No tablet, o
 * código precisa ser igual ao das configurações do app: se não for, alguém se pôs no meio no primeiro contato.
 * @param {ProgramaDeImpressao} programa @returns {string}
 */
function conexaoDoPrograma({ conexao_segura: segura, codigo_de_verificacao: codigo, sistema }) {
  if (!segura) return ` · <span class="aviso-da-conexao">sem criptografia: atualize ${sistema === 'android' ? 'o app' : 'o programa'} para a 2.42 ou mais recente</span>`;
  return codigo ? ` · conexão segura · código <strong>${escaparHtml(codigo)}</strong> (confira no tablet)` : ' · conexão segura';
}

/** @param {ProgramaDeImpressao} programa @returns {string} */
const itemDoComputador = (programa) => `
        <li><span><strong>${escaparHtml(programa.computador)}</strong> ${seloDoComputador(programa)}
          <span class="dica">${NOMES_DOS_SISTEMAS[programa.sistema] ?? 'Windows'} · ${comPlural(programa.impressoras.length, 'impressora', 'impressoras')}${versaoDoPrograma(programa)}${ipDoPrograma(programa)}${conexaoDoPrograma(programa)}</span></span>
          <span class="acoes">
            ${programa.aprovado
              ? `<button type="button" class="btn pequeno secundario" data-computador="adicionar" data-id="${programa.id}">Adicionar impressora</button>`
              : `<button type="button" class="btn pequeno" data-computador="aprovar" data-id="${programa.id}">Aprovar</button>`}
            <button type="button" class="btn pequeno secundario" data-computador="excluir" data-id="${programa.id}">Excluir</button>
          </span></li>`;

/** @param {ProgramaDeImpressao[]} programas @returns {string} */
export function listaDosComputadores(programas) {
  if (!programas.length) {
    return `<p class="dica">Nenhum ainda. Instale o programa "SSC Impressão do Totem" no computador do totem, ou o app "SSC Totem" no tablet:
      eles acham este servidor sozinhos e aparecem aqui em alguns segundos.</p>`;
  }
  return `<ul class="computadores-do-totem">${programas.map(itemDoComputador).join('')}</ul>`;
}

/** @param {ProgramaDeImpressao} programa @param {() => Promise<void>} recarregar @returns {void} */
function confirmarExclusao(programa, recarregar) {
  abrirJanela({
    titulo: 'Excluir este computador?', ok: 'Excluir', perigo: true,
    corpo: `<p>"${escaparHtml(programa.computador)}" e as impressoras dele saem da lista. Se o programa continuar instalado, o computador volta
      a aparecer aguardando aprovação.</p>`,
    aoConfirmar: async () => {
      await chamarApi(`/admin/programas-de-impressao/${programa.id}`, { metodo: 'DELETE' });
      mostrarAviso('Computador excluído.', 'ok');
      await recarregar();
    },
  });
}

/**
 * @param {HTMLElement} botao @param {ProgramaDeImpressao[]} programas @param {() => Promise<void>} recarregar
 * @returns {Promise<void>}
 */
export async function acaoNoComputador(botao, programas, recarregar) {
  const programa = programas.find(({ id }) => id === botao.dataset.id);
  if (!programa) return;
  const acao = botao.dataset.computador;
  if (acao === 'excluir') {
    confirmarExclusao(programa, recarregar);
    return;
  }
  if (acao === 'aprovar') {
    await chamarApi(`/admin/programas-de-impressao/${programa.id}/aprovar`, { metodo: 'POST' });
    await recarregar();
  }
  abrirImpressoraDoComputador(programa, {}, recarregar);
}
