// Configurações › Backups: cópias do banco (automáticas, manuais, de segurança e enviadas), baixar para
// guardar fora do servidor e restaurar. Restaurar troca todos os dados: pede a senha e desconecta todos.
/** @import { ItemDeBackup } from '../../tipos-do-painel' */
import { chamarApi, tokenDaSessao } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataIsoLocal, dataBrasileira, horaMinutoLocal } from '../../../shared/formatos-de-data.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';
import { sairDoPainel } from '../../sessao/entrada-no-painel.js';

const NOME_DO_TIPO = { automatico: 'Automático', manual: 'Manual', seguranca: 'Antes da restauração', enviado: 'Enviado' };

/** @param {number} bytes @returns {string} */
const tamanhoLegivel = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

/** @param {string} iso @returns {string} 09/12/2026 21:05 */
function dataHoraDoBackup(iso) {
  const instante = new Date(iso);
  return `${dataBrasileira(dataIsoLocal(instante))} ${horaMinutoLocal(instante)}`;
}

/** @returns {string} a seção vazia; a lista chega por carregarSecaoDeBackups */
export const secaoDeBackups = () => `
    <section id="secao-backups" class="cartao secao-backups">
      <div class="topo-da-secao">
        <h2>Backups</h2>
        <div class="acoes-da-secao">
          <button type="button" class="btn" data-backup="fazer">Fazer backup agora</button>
          <label class="btn secundario">Enviar um backup<input type="file" id="arquivo-de-backup" accept=".db" hidden></label>
        </div>
      </div>
      <div class="conteudo-dos-backups"><p class="dica">Lendo os backups…</p></div>
    </section>`;

/** @param {ItemDeBackup} item @returns {string} */
const linhaDoBackup = ({ nome, tipo, criadoEm, tamanho }) => `
          <tr>
            <td data-rotulo="Data"><strong>${dataHoraDoBackup(criadoEm)}</strong></td>
            <td data-rotulo="Tipo">${NOME_DO_TIPO[tipo]}</td>
            <td data-rotulo="Tamanho">${tamanhoLegivel(tamanho)}</td>
            <td class="celula-acoes"><div class="acoes">
              <button type="button" class="btn secundario pequeno" data-backup="baixar" data-nome="${escaparHtml(nome)}">Baixar</button>
              <button type="button" class="btn secundario pequeno" data-backup="restaurar" data-nome="${escaparHtml(nome)}" data-quando="${escaparHtml(criadoEm)}">Restaurar</button>
            </div></td>
          </tr>`;

/** @param {{ pasta: string, dias: number, itens: ItemDeBackup[] }} backups @returns {string} */
function conteudoDosBackups({ pasta, dias, itens }) {
  const tabela = itens.length ? `
      <div class="tabela-rolagem"><table class="tabela em-cartoes">
        <thead><tr><th>Data</th><th>Tipo</th><th>Tamanho</th><th></th></tr></thead>
        <tbody>${itens.map(linhaDoBackup).join('')}</tbody>
      </table></div>` : '<p class="dica">Nenhum backup ainda. O primeiro automático sai hoje; use "Fazer backup agora" para não esperar.</p>';
  return `
      <p class="dica">Todo dia o SSC guarda uma cópia dos dados e mantém os últimos ${dias} dias, nesta pasta do servidor:</p>
      <code class="caminho-backup">${escaparHtml(pasta)}</code>
      <p class="dica">Baixe um backup de vez em quando e guarde fora deste computador (HD externo ou nuvem da clínica): se o servidor quebrar, é com ele que a clínica volta.</p>
      ${tabela}`;
}

/** @returns {Promise<void>} */
export async function carregarSecaoDeBackups() {
  const backups = await chamarApi('/admin/backups');
  const conteudo = document.querySelector('#secao-backups .conteudo-dos-backups');
  if (conteudo) conteudo.innerHTML = conteudoDosBackups(/** @type {{ pasta: string, dias: number, itens: ItemDeBackup[] }} */ (backups));
}

/** O backup vem com o token da sessão, então não dá para ser um link comum. @param {string} nome @returns {Promise<void>} */
async function baixarBackup(nome) {
  const resposta = await fetch(`/api/admin/backups/${encodeURIComponent(nome)}`, { headers: { Authorization: `Bearer ${tokenDaSessao.ler()}` } });
  if (!resposta.ok) throw new Error(`Não foi possível baixar o backup (erro ${resposta.status}).`);
  const endereco = URL.createObjectURL(await resposta.blob());
  const link = Object.assign(document.createElement('a'), { href: endereco, download: nome });
  link.click();
  setTimeout(() => URL.revokeObjectURL(endereco), 60_000);
}

/** @param {string} nome @param {string} quando ISO @returns {void} */
function confirmarRestauracao(nome, quando) {
  abrirJanela({
    titulo: 'Restaurar este backup?',
    ok: 'Restaurar',
    corpo: `
      <p>Os dados voltam a ser os de <strong>${dataHoraDoBackup(quando)}</strong>. Tudo o que foi feito depois (senhas, consultas, cadastros e configurações) sai do sistema.</p>
      <p class="dica">Antes, o SSC guarda os dados de agora como um backup "Antes da restauração", para desfazer se precisar. Depois, todos os computadores precisam entrar de novo. A sua senha continua a mesma; a dos outros usuários volta a ser a da época do backup.</p>
      <label>Confirme a sua senha de administrador <input name="senha" type="password" required autocomplete="current-password"></label>`,
    aoConfirmar: async ({ senha }) => {
      await chamarApi(`/admin/backups/${encodeURIComponent(nome)}/restaurar`, { metodo: 'POST', corpo: { senha } });
      // a restauração encerrou todas as sessões, inclusive esta
      sairDoPainel();
      mostrarAviso('Backup restaurado. Entre de novo para continuar.', 'ok');
    },
  });
}

/** @param {HTMLElement} botao @returns {void} */
function aoClicar(botao) {
  const { backup: acao, nome = '', quando = '' } = botao.dataset;
  if (acao === 'restaurar') return confirmarRestauracao(nome, quando);
  executarComTratamento(async () => {
    if (acao === 'baixar') return baixarBackup(nome);
    await chamarApi('/admin/backups', { metodo: 'POST' });
    mostrarAviso('Backup feito. Ele já está na lista abaixo.', 'ok');
    await carregarSecaoDeBackups();
  });
}

/** @returns {void} */
export function ligarSecaoDeBackups() {
  const secao = document.getElementById('secao-backups');
  secao?.addEventListener('click', (evento) => {
    const botao = /** @type {HTMLElement} */ (evento.target).closest('[data-backup]');
    if (botao) aoClicar(/** @type {HTMLElement} */ (botao));
  });
  const arquivo = /** @type {HTMLInputElement | null} */ (document.getElementById('arquivo-de-backup'));
  arquivo?.addEventListener('change', () => executarComTratamento(async () => {
    const escolhido = arquivo.files?.[0];
    if (!escolhido) return;
    await chamarApi('/admin/backups/enviar', { metodo: 'POST', arquivo: escolhido });
    arquivo.value = '';
    mostrarAviso('Backup recebido e conferido. Ele aparece na lista como "Enviado"; para usá-lo, clique em Restaurar.', 'ok');
    await carregarSecaoDeBackups();
  }));
  executarComTratamento(carregarSecaoDeBackups);
}
