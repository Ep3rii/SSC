// Personalização escolhida durante a instalação: nome da clínica, logo e paleta de cores.
// Os instaladores chamam este programa com o Node do próprio SSC, antes de iniciar o serviço:
//   node personalizar-na-instalacao.js --pasta-de-dados <pasta> [--perguntar]
// Sem --perguntar usa só as variáveis SSC_NOME_CLINICA, SSC_LOGO, SSC_PALETA, SSC_COR_PRINCIPAL, SSC_COR_DESTAQUE e SSC_COR_TERCIARIA.
// Grava os arquivos que o servidor aplica ao iniciar; nada aqui interrompe a instalação.
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { conferirEscolhas, listaDasPaletas, nomeDaPaleta, PALETA_PERSONALIZADA } = require('./escolhas-da-instalacao');

/** @typedef {import('./escolhas-da-instalacao').RespostasDaInstalacao} RespostasDaInstalacao */
/** @typedef {import('./escolhas-da-instalacao').EscolhasConferidas} EscolhasConferidas */

/** @param {string} texto @returns {void} */
const escrever = (texto) => { process.stdout.write(`${texto}\n`); };

/** @param {string[]} argumentos @returns {{ pastaDeDados: string, perguntar: boolean }} */
function lerArgumentos(argumentos) {
  const posicao = argumentos.indexOf('--pasta-de-dados');
  const pastaDeDados = posicao >= 0 ? argumentos[posicao + 1] : '';
  if (!pastaDeDados) throw new Error(`Falta --pasta-de-dados <pasta>; recebido: ${argumentos.join(' ') || '(nada)'}.`);
  return { pastaDeDados, perguntar: argumentos.includes('--perguntar') };
}

/** @param {NodeJS.ProcessEnv} ambiente @returns {RespostasDaInstalacao} */
const respostasDoAmbiente = (ambiente) => ({
  nome: ambiente.SSC_NOME_CLINICA, logo: ambiente.SSC_LOGO, paleta: ambiente.SSC_PALETA,
  corPrincipal: ambiente.SSC_COR_PRINCIPAL, corDestaque: ambiente.SSC_COR_DESTAQUE, corTerciaria: ambiente.SSC_COR_TERCIARIA,
});

/** Lê linha a linha; entrada encerrada conta como "Enter" (pular). @returns {(pergunta: string) => Promise<string>} */
function criarPerguntador() {
  const linhas = readline.createInterface({ input: process.stdin, terminal: false })[Symbol.asyncIterator]();
  return async (pergunta) => {
    process.stdout.write(pergunta);
    const { value, done } = await linhas.next();
    return done ? '' : String(value);
  };
}

/** Só pergunta o que as variáveis não trouxeram. @param {RespostasDaInstalacao} respostas @returns {Promise<RespostasDaInstalacao>} */
async function perguntarOQueFalta(respostas) {
  const perguntar = criarPerguntador();
  escrever('\nPersonalização (Enter pula e mantém como está; tudo pode ser mudado depois em Configurações › Aparência)');
  const nome = respostas.nome ?? await perguntar('  Nome da clínica: ');
  const logo = respostas.logo ?? await perguntar('  Arquivo do logo (PNG, JPEG, WebP ou SVG, até 1 MB): ');
  const paleta = respostas.paleta ?? await perguntar(`  Paleta de cores:\n${listaDasPaletas()}\n  Número da paleta: `);
  const completas = { ...respostas, nome, logo, paleta };
  if (conferirEscolhas({ paleta }).escolhas.paleta !== PALETA_PERSONALIZADA) return completas;
  completas.corPrincipal = respostas.corPrincipal ?? await perguntar('  Cor primária, de textos e menu (#RRGGBB): ');
  completas.corDestaque = respostas.corDestaque ?? await perguntar('  Cor secundária, de botões e preferencial (#RRGGBB): ');
  completas.corTerciaria = respostas.corTerciaria ?? await perguntar('  Cor terciária, de chamadas e senha normal (#RRGGBB): ');
  return completas;
}

/** @param {string} pastaDeDados @param {EscolhasConferidas} conferidas @returns {void} */
function gravarParaOServidor(pastaDeDados, { escolhas, logo }) {
  fs.mkdirSync(pastaDeDados, { recursive: true });
  if (Object.keys(escolhas).length) fs.writeFileSync(path.join(pastaDeDados, 'personalizacao-da-instalacao.json'), JSON.stringify(escolhas));
  if (logo) fs.copyFileSync(logo, path.join(pastaDeDados, `personalizacao-logo${path.extname(logo).toLowerCase()}`));
}

/** @param {EscolhasConferidas} conferidas @returns {void} */
function resumir({ escolhas, logo, problemas }) {
  for (const problema of problemas) escrever(`  ! ${problema} (ignorado)`);
  const partes = [
    escolhas.nome_clinica && `nome "${escolhas.nome_clinica}"`, escolhas.paleta && `paleta ${nomeDaPaleta(escolhas.paleta)}`, logo && 'logo',
  ].filter(Boolean);
  escrever(partes.length ? `  Personalização: ${partes.join(', ')}.` : '  Personalização: nada mudou.');
}

/** @returns {Promise<void>} */
async function personalizarNaInstalacao() {
  const { pastaDeDados, perguntar } = lerArgumentos(process.argv.slice(2));
  const doAmbiente = respostasDoAmbiente(process.env);
  const conferidas = conferirEscolhas(perguntar ? await perguntarOQueFalta(doAmbiente) : doAmbiente);
  gravarParaOServidor(pastaDeDados, conferidas);
  resumir(conferidas);
}

personalizarNaInstalacao().catch((erro) => {
  escrever(`  ! Personalização não aplicada: ${erro instanceof Error ? erro.message : String(erro)}`);
});
