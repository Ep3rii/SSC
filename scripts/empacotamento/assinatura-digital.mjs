// Assinatura digital (opcional) do instalador do Windows: ver scripts/instalador/assinar.sh e o README.
// Os arquivos de chave entram no container pelo tar da compilação e nunca vão para o dist/.
import fs from 'node:fs';
import path from 'node:path';

/** @typedef {import('./tipos-do-empacotamento.mjs').AssinaturaPreparada} AssinaturaPreparada */
/** @typedef {import('./tipos-do-empacotamento.mjs').RegistrarEvento} RegistrarEvento */

/** Só os nomes vão na linha de comando do docker; os valores são herdados do ambiente (senhas não aparecem). */
const VARIAVEIS_HERDADAS = ['SSC_ASSINATURA_TIPO', 'SSC_ASSINATURA_KEYSTORE', 'SSC_ASSINATURA_ALIAS', 'SSC_ASSINATURA_SENHA', 'SSC_ASSINATURA_TIMESTAMP'];

/** @param {string | undefined} origem @param {string} pastaDaAssinatura @param {string} nome @returns {void} */
function copiarParaAssinatura(origem, pastaDaAssinatura, nome) {
  if (!origem || !fs.existsSync(origem)) return;
  fs.mkdirSync(pastaDaAssinatura, { recursive: true });
  fs.copyFileSync(origem, path.join(pastaDaAssinatura, nome));
}

/**
 * @param {{ pastaDeCompilacao: string, pastaDoInstalador: string, ambiente: NodeJS.ProcessEnv, registrar: RegistrarEvento }} opcoes
 * @returns {AssinaturaPreparada}
 */
export function prepararAssinatura({ pastaDeCompilacao, pastaDoInstalador, ambiente, registrar }) {
  if (!ambiente.SSC_ASSINATURA_TIPO && !ambiente.SSC_ASSINATURA_PFX) {
    registrar('assinatura_digital', { ligada: false, como_ligar: 'defina SSC_ASSINATURA_PFX ou SSC_ASSINATURA_TIPO' });
    return { ligada: false, argumentosDoDocker: [] };
  }
  fs.copyFileSync(path.join(pastaDoInstalador, 'assinar.sh'), path.join(pastaDeCompilacao, 'assinar.sh'));
  const pastaDaAssinatura = path.join(pastaDeCompilacao, 'assinatura');
  if (ambiente.SSC_ASSINATURA_PFX) {
    fs.mkdirSync(pastaDaAssinatura, { recursive: true });
    fs.copyFileSync(ambiente.SSC_ASSINATURA_PFX, path.join(pastaDaAssinatura, 'chave.pfx'));
  }
  copiarParaAssinatura(ambiente.SSC_ASSINATURA_CERTFILE, pastaDaAssinatura, 'cadeia.pem');
  const argumentosDoDocker = VARIAVEIS_HERDADAS.filter((nome) => ambiente[nome]).flatMap((nome) => ['-e', nome]);
  if (ambiente.SSC_ASSINATURA_CERTFILE) argumentosDoDocker.push('-e', 'SSC_ASSINATURA_CERTFILE=assinatura/cadeia.pem');
  registrar('assinatura_digital', { ligada: true, tipo: ambiente.SSC_ASSINATURA_TIPO || 'PKCS12' });
  return { ligada: true, argumentosDoDocker };
}
