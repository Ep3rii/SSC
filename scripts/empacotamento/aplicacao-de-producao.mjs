// Etapa 1: a aplicação com as dependências de produção, os avisos de terceiros e o ssc-app.tar.gz.
import fs from 'node:fs';
import path from 'node:path';
import { executarNpm, executarTar } from './comandos-externos.mjs';
import { licencaSemArquivo } from './licenca-sem-arquivo.mjs';

/** @typedef {import('./tipos-do-empacotamento.mjs').ContextoDoEmpacotamento} ContextoDoEmpacotamento */
/** @typedef {{ name: string, version: string, license?: string, homepage?: string, main?: string }} PacoteDoNpm */

const ITENS_DA_APLICACAO = ['server', 'web', 'package.json', 'package-lock.json', 'README.md', 'LICENSE', 'TERMOS-DE-LICENCA.md', 'SECURITY.md', 'docs'];
const SEPARADOR_DE_LICENCAS = '-'.repeat(100);

/** @param {string} pasta @returns {string} */
function textoDaLicenca(pasta) {
  const arquivo = fs.readdirSync(pasta).find((nome) => /^(licen[sc]e|copying)(\.(md|txt))?$/i.test(nome));
  return arquivo ? fs.readFileSync(path.join(pasta, arquivo), 'utf8').trim() : '';
}

/** Pastas de node_modules com package.json, incluindo os pacotes com escopo (@org/nome). @param {string} modulos @returns {[string, PacoteDoNpm][]} */
function pacotesInstalados(modulos) {
  const pastas = fs.readdirSync(modulos).filter((nome) => !nome.startsWith('.'))
    .flatMap((nome) => (nome.startsWith('@') ? fs.readdirSync(path.join(modulos, nome)).map((filho) => path.join(nome, filho)) : [nome]));
  /** @type {[string, PacoteDoNpm][]} */
  const pacotes = pastas.filter((pasta) => fs.existsSync(path.join(modulos, pasta, 'package.json')))
    .map((pasta) => [pasta, JSON.parse(fs.readFileSync(path.join(modulos, pasta, 'package.json'), 'utf8'))]);
  return pacotes.sort(([a], [b]) => a.localeCompare(b));
}

/** @param {string} pasta @param {PacoteDoNpm} pacote @returns {string} */
function blocoDoPacote(pasta, pacote) {
  const site = pacote.homepage ? `\n${pacote.homepage}` : '';
  return `${pacote.name} ${pacote.version} — licença ${pacote.license || 'ver texto'}${site}\n\n${textoDaLicenca(pasta) || licencaSemArquivo(pasta, pacote)}`;
}

/**
 * Avisos de terceiros (obrigatórios ao redistribuir): licença de cada dependência e das fontes Poppins e Lexend.
 * A licença do Node.js acompanha o próprio Node (arquivo LICENSE na pasta do Node).
 * @param {ContextoDoEmpacotamento} contexto @returns {void}
 */
function gerarAvisosDeTerceiros({ raiz, app, versao, registrar }) {
  const modulos = path.join(app, 'node_modules');
  const pacotes = pacotesInstalados(modulos);
  const blocos = pacotes.map(([pasta, pacote]) => blocoDoPacote(path.join(modulos, pasta), pacote));
  const licencaDaFonte = (/** @type {string} */ arquivo) => fs.readFileSync(path.join(raiz, 'web', 'shared', 'fontes', arquivo), 'utf8').trim();
  blocos.push(`Poppins (fonte) — SIL Open Font License 1.1\n\n${licencaDaFonte('OFL.txt')}`);
  // a Lexend, só nas senhas da TV
  blocos.push(`Lexend (fonte) — SIL Open Font License 1.1\n\n${licencaDaFonte('OFL-lexend.txt')}`);
  fs.writeFileSync(path.join(app, 'THIRD-PARTY-NOTICES.txt'), `AVISOS DE TERCEIROS — SSC ${versao}
O SSC é software proprietário (veja LICENSE e TERMOS-DE-LICENCA.md). Ele inclui os componentes de código aberto
abaixo, cada um distribuído sob a sua própria licença, reproduzida integralmente. Os pacotes de instalação também
incluem o Node.js (https://nodejs.org), cuja licença acompanha o próprio Node.js (arquivo LICENSE na pasta do Node).
${'='.repeat(100)}

${blocos.join(`\n\n${SEPARADOR_DE_LICENCAS}\n\n`)}
`);
  registrar('avisos_de_terceiros_gerados', { pacotes: pacotes.length, fontes: 'Poppins, Lexend' });
}

/** @param {ContextoDoEmpacotamento} contexto @returns {void} */
export function gerarAplicacaoDeProducao(contexto) {
  const { raiz, dist, temp, app, registrar } = contexto;
  fs.mkdirSync(app, { recursive: true });
  for (const item of ITENS_DA_APLICACAO) fs.cpSync(path.join(raiz, item), path.join(app, item), { recursive: true });
  registrar('instalando_dependencias_de_producao');
  executarNpm(['ci', '--omit=dev', '--no-audit', '--no-fund'], app);
  gerarAvisosDeTerceiros(contexto);
  registrar('gerando_pacote', { arquivo: 'ssc-app.tar.gz' });
  executarTar(['-czf', path.join(dist, 'ssc-app.tar.gz'), 'ssc'], temp);
}
