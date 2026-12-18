// Configurações › Backups › "Cópia fora do servidor": a pasta de um pen drive, HD externo ou da rede que recebe
// o backup de todo dia. Mostra a última cópia, o motivo de uma falha e o espaço livre nos dois discos.
/** @import { EspacoEmDisco, SituacaoDaCopiaDoBackup } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira } from '../../../shared/formatos-de-data.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { mostrarAvisoDeBackup } from '../../sessao/aviso-de-backup.js';

const GB = 1024 ** 3;

/** @param {string} titulo @param {EspacoEmDisco | null} espaco @returns {string} barra com o espaço usado */
function barraDeEspaco(titulo, espaco) {
  if (!espaco) return '';
  const usado = Math.round(((espaco.total - espaco.livre) / espaco.total) * 100);
  const livre = (espaco.livre / GB).toFixed(1).replace('.', ',');
  return `
        <div class="espaco-em-disco${usado >= 90 ? ' quase-cheio' : ''}">
          <span>${escaparHtml(titulo)}: <strong>${livre} GB livres</strong></span>
          <span class="barra-de-espaco" role="img" aria-label="${usado}% ocupado"><i style="width:${usado}%"></i></span>
        </div>`;
}

/** @param {SituacaoDaCopiaDoBackup} copia @returns {string} */
function situacaoDaCopia({ destino, ultima_copia: ultima, erro }) {
  if (!destino) return '<p class="dica">Desligada. Escolha uma pasta para o SSC copiar o backup de todo dia para fora deste computador.</p>';
  if (erro) return `<p class="aviso-tema" role="alert">A última tentativa falhou: ${escaparHtml(erro)}</p>`;
  if (!ultima) return '<p class="dica">Pasta escolhida. A primeira cópia sai com o próximo backup.</p>';
  return `<p class="situacao-da-copia">Última cópia: <strong>${escaparHtml(dataBrasileira(ultima.slice(0, 10)))} às ${escaparHtml(ultima.slice(11, 16))}</strong>, em
    <code>${escaparHtml(destino)}\\SSC-backups</code></p>`;
}

/** @param {boolean} cifrada @returns {string} */
const protecaoDaCopia = (cifrada) => `
        <div class="linha-da-copia">
          <p class="dica">${cifrada
    ? '<strong>Protegida com senha</strong>: as cópias saem cifradas, e um pen drive perdido não expõe os pacientes.'
    : '<strong>Sem senha</strong>: quem pegar o pen drive ou abrir a pasta da rede consegue ler os dados dos pacientes.'}</p>
          <button type="button" class="btn secundario pequeno" data-backup="senhaDaCopia" data-cifrada="${cifrada ? '1' : ''}">${cifrada ? 'Trocar a senha' : 'Proteger com senha'}</button>
        </div>`;

/**
 * Proteger (ou tirar a proteção) das próximas cópias. A senha não fica guardada no SSC: sem ela, a cópia não abre em
 * outro computador.
 * @param {boolean} cifrada @param {() => Promise<void>} depois @returns {void}
 */
export function abrirSenhaDaCopia(cifrada, depois) {
  abrirJanela({
    titulo: cifrada ? 'Trocar a senha da cópia' : 'Proteger a cópia com senha',
    ok: 'Salvar',
    corpo: `
      <p class="dica">As próximas cópias saem cifradas. <strong>Anote a senha e guarde-a fora deste computador</strong>: se o servidor quebrar, ela é pedida para abrir a cópia em outro. As cópias que já estão na pasta continuam como estavam.</p>
      <label>Senha da cópia ${cifrada ? '<span class="dica">(em branco: as próximas cópias saem sem senha)</span>' : ''}
        <input name="senha_da_copia" type="password" minlength="8" maxlength="200" ${cifrada ? '' : 'required'} autocomplete="new-password"></label>
      <label>Repita a senha da cópia <input name="repetida" type="password" maxlength="200" autocomplete="new-password"></label>
      <label>Confirme a sua senha de administrador <input name="senha" type="password" required autocomplete="current-password"></label>`,
    aoConfirmar: async ({ senha_da_copia: senhaDaCopia, repetida, senha }) => {
      if (senhaDaCopia !== repetida) throw new Error('As duas senhas da cópia não são iguais.');
      await chamarApi('/admin/backups/copia/senha', { metodo: 'PUT', corpo: { senha_da_copia: senhaDaCopia, senha } });
      mostrarAviso(senhaDaCopia ? 'As próximas cópias saem protegidas com senha.' : 'As próximas cópias saem sem senha.', 'ok');
      await depois();
    },
  });
}

/** @param {SituacaoDaCopiaDoBackup} copia @returns {string} */
export function blocoDaCopia(copia) {
  return `
      <div class="copia-do-backup">
        <h3>Cópia fora do servidor</h3>
        <p class="dica">Um pen drive, um HD externo ou uma pasta da rede (ex.: <code>E:\\</code> ou <code>\\\\servidor\\backups</code>).
          Todo dia, depois do backup, o SSC copia o arquivo para lá e guarda os mesmos dias.</p>
        <div class="linha-da-copia">
          <label>Pasta da cópia <input id="destino-do-backup" value="${escaparHtml(copia.destino)}" placeholder="E:\\" spellcheck="false" autocomplete="off"></label>
          <button type="button" class="btn" data-backup="salvarDestino">Salvar pasta</button>
          ${copia.destino ? `<button type="button" class="btn secundario" data-backup="copiarAgora">Copiar agora</button>
          <button type="button" class="btn link" data-backup="desligarCopia">Desligar</button>` : ''}
        </div>
        ${situacaoDaCopia(copia)}
        ${copia.destino ? protecaoDaCopia(copia.cifrada) : ''}
        <div class="espacos-em-disco">${barraDeEspaco('Disco do servidor', copia.espaco.servidor)}${barraDeEspaco('Pasta da cópia', copia.espaco.destino)}</div>
      </div>`;
}

/**
 * @param {'salvarDestino' | 'copiarAgora' | 'desligarCopia'} acao
 * @returns {Promise<SituacaoDaCopiaDoBackup>}
 */
export async function agirNaCopia(acao) {
  const campo = /** @type {HTMLInputElement | null} */ (document.getElementById('destino-do-backup'));
  /** @type {SituacaoDaCopiaDoBackup} */
  const copia = acao === 'copiarAgora'
    ? await chamarApi('/admin/backups/copiar', { metodo: 'POST' })
    : await chamarApi('/admin/backups/destino', { metodo: 'PUT', corpo: { destino: acao === 'desligarCopia' ? '' : campo?.value ?? '' } });
  mostrarAvisoDeBackup(copia.alertas);
  if (copia.erro) mostrarAviso(`A cópia não foi feita: ${copia.erro}`, 'erro');
  else mostrarAviso(copia.destino ? `Cópia em dia, em ${copia.destino}.` : 'Cópia fora do servidor desligada.', 'ok');
  return copia;
}
