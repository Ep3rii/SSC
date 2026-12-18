// Configurações › Backups › "Enviar backup": um backup do SSC vindo de outro computador. Uma cópia protegida com
// senha (pen drive, pasta da rede) precisa da senha dela, que vai num cabeçalho junto com o arquivo.
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';

/** O começo de uma cópia cifrada (server/manutencao/backup-cifrado.js). */
const MARCA_DA_COPIA_CIFRADA = 'SSC-CIFRADO-1\n';

/** @param {Blob} arquivo @returns {Promise<boolean>} */
const ehCopiaCifrada = async (arquivo) => (await arquivo.slice(0, MARCA_DA_COPIA_CIFRADA.length).text()) === MARCA_DA_COPIA_CIFRADA;

/** @param {Blob} arquivo @param {Record<string, string>} cabecalhos @param {() => Promise<void>} depois @returns {Promise<void>} */
async function enviar(arquivo, cabecalhos, depois) {
  await chamarApi('/admin/backups/enviar', { metodo: 'POST', arquivo, cabecalhos });
  mostrarAviso('Backup recebido e conferido. Ele aparece na lista como "Enviado"; para usá-lo, clique em Restaurar.', 'ok');
  await depois();
}

/** @param {Blob} arquivo o escolhido @param {() => Promise<void>} depois recarrega a lista @returns {Promise<void>} */
export async function enviarArquivoDeBackup(arquivo, depois) {
  if (!(await ehCopiaCifrada(arquivo))) return enviar(arquivo, {}, depois);
  abrirJanela({
    titulo: 'Cópia protegida com senha',
    ok: 'Enviar',
    corpo: `
      <p>Este arquivo é uma cópia do backup protegida com senha. Informe a senha que foi escolhida para a cópia.</p>
      <label>Senha da cópia <input name="senha_da_copia" type="password" required maxlength="200" autocomplete="off"></label>`,
    aoConfirmar: ({ senha_da_copia: senha }) => enviar(arquivo, { 'X-Senha-Da-Copia': String(senha) }, depois),
  });
  return undefined;
}
