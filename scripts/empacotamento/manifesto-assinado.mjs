// O manifesto da versão: o SHA-256 de cada pacote de dist/ (no formato do sha256sum, para conferir também à mão) e
// a assinatura Ed25519 dele, com a chave das versões do titular. O "Atualizar agora" das clínicas só instala o que
// confere com a chave pública embutida no SSC (server/atualizacoes/assinatura-das-versoes.js). A chave privada fica
// fora do repositório: ~/.ssc/versoes/chave-privada.pem, ou o caminho em SSC_CHAVE_DAS_VERSOES.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

/** @typedef {import('./tipos-do-empacotamento.d.mts').ContextoDoEmpacotamento} ContextoDoEmpacotamento */

const { CHAVE_PUBLICA_DAS_VERSOES, assinaturaConfere, nomesDoManifesto } = createRequire(import.meta.url)('../../server/atualizacoes/assinatura-das-versoes.js');

const CHAVE_PADRAO = path.join(os.homedir(), '.ssc', 'versoes', 'chave-privada.pem');

/** @param {string} arquivo @returns {string} */
const sha256DoArquivo = (arquivo) => crypto.createHash('sha256').update(fs.readFileSync(arquivo)).digest('hex');

/**
 * @param {Pick<ContextoDoEmpacotamento, 'dist' | 'versao' | 'registrar'>} contexto
 * @param {{ caminhoDaChave?: string, chavePublica?: string }} [opcoes] os testes usam outra chave
 * @returns {void} lança sem a chave, ou se ela não for a das versões: uma versão sem assinatura válida seria recusada
 */
export function gerarManifestoAssinado({ dist, versao, registrar }, opcoes = {}) {
  const { caminhoDaChave = process.env.SSC_CHAVE_DAS_VERSOES || CHAVE_PADRAO, chavePublica = CHAVE_PUBLICA_DAS_VERSOES } = opcoes;
  if (!fs.existsSync(caminhoDaChave)) {
    throw new Error(`Chave das versões não encontrada em ${caminhoDaChave}: sem ela, o "Atualizar agora" das clínicas recusa esta versão. `
      + 'Restaure a cópia de segurança da chave ou informe o caminho em SSC_CHAVE_DAS_VERSOES.');
  }
  const { manifesto: nomeDoManifesto, assinatura: nomeDaAssinatura } = nomesDoManifesto(versao);
  const pacotes = fs.readdirSync(dist)
    .filter((nome) => ![nomeDoManifesto, nomeDaAssinatura].includes(nome) && fs.statSync(path.join(dist, nome)).isFile())
    .sort();
  const manifesto = Buffer.from(pacotes.map((nome) => `${sha256DoArquivo(path.join(dist, nome))}  ${nome}\n`).join(''));
  const assinatura = crypto.sign(null, manifesto, crypto.createPrivateKey(fs.readFileSync(caminhoDaChave))).toString('base64');
  if (!assinaturaConfere(manifesto, assinatura, chavePublica)) {
    throw new Error(`A chave em ${caminhoDaChave} não é a chave das versões (a assinatura não confere com a chave pública embutida no SSC).`);
  }
  fs.writeFileSync(path.join(dist, nomeDoManifesto), manifesto);
  fs.writeFileSync(path.join(dist, nomeDaAssinatura), `${assinatura}\n`);
  registrar('manifesto_assinado', { arquivo: `dist/${nomeDoManifesto}`, pacotes: pacotes.length });
}
