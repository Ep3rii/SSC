// Confere o que foi escolhido no instalador (nome da clínica, logo e paleta) antes de gravar para o servidor.
// O servidor confere de novo ao aplicar (server/aparencia/personalizacao-da-instalacao.js).
const fs = require('node:fs');
const path = require('node:path');
const { FORMATO_HEX } = require('../aparencia/cores-acessiveis');
const { TAMANHO_MAXIMO_BYTES } = require('../aparencia/logo-da-clinica');
const { PALETAS_PRONTAS, PALETA_PERSONALIZADA } = require('../aparencia/paletas-prontas');

const EXTENSOES_DO_LOGO = ['.png', '.jpg', '.jpeg', '.webp', '.svg'];
const TAMANHO_MAXIMO_DO_NOME = 80;
/** Ordem mostrada no instalador: o número digitado escolhe a paleta. */
const ORDEM_DAS_PALETAS = [...Object.keys(PALETAS_PRONTAS), PALETA_PERSONALIZADA];

/** @typedef {{ nome?: string, logo?: string, paleta?: string, corPrincipal?: string, corDestaque?: string, corTerciaria?: string }} RespostasDaInstalacao */
/** @typedef {{ escolhas: Record<string, string>, logo: string | null, problemas: string[] }} EscolhasConferidas */

/** @param {string} id @returns {string} */
const nomeDaPaleta = (id) => PALETAS_PRONTAS[id]?.nome ?? 'Personalizada';

/** @returns {string} lista numerada para a pergunta do instalador */
const listaDasPaletas = () => ORDEM_DAS_PALETAS.map((id, posicao) => `  ${posicao + 1}) ${nomeDaPaleta(id)}`).join('\n');

/** Aceita o número da lista, o id ou o nome. @param {string} resposta @returns {string | null} */
function paletaDaResposta(resposta) {
  const texto = resposta.trim().toLowerCase();
  const porNumero = ORDEM_DAS_PALETAS[Number(texto) - 1];
  if (/^\d+$/.test(texto)) return porNumero ?? null;
  return ORDEM_DAS_PALETAS.find((id) => id === texto || nomeDaPaleta(id).toLowerCase() === texto) ?? null;
}

/** @param {string} caminho @returns {string | null} problema, ou null se o logo serve */
function problemaDoLogo(caminho) {
  if (!fs.existsSync(caminho) || !fs.statSync(caminho).isFile()) return `Logo não encontrado: ${caminho}.`;
  if (!EXTENSOES_DO_LOGO.includes(path.extname(caminho).toLowerCase())) return `Logo em formato não aceito (${path.basename(caminho)}): use PNG, JPEG, WebP ou SVG.`;
  const tamanho = fs.statSync(caminho).size;
  return tamanho > TAMANHO_MAXIMO_BYTES ? `Logo grande demais: ${tamanho} bytes, máximo ${TAMANHO_MAXIMO_BYTES} (1 MB).` : null;
}

/**
 * Cores só valem com a paleta personalizada; sem elas, o servidor usa as do SSC.
 * @param {RespostasDaInstalacao} respostas @param {Record<string, string>} escolhas @param {string[]} problemas
 * @returns {void}
 */
function conferirCores({ corPrincipal, corDestaque, corTerciaria }, escolhas, problemas) {
  const cores = [['cor_principal', 'Cor primária', corPrincipal], ['cor_destaque', 'Cor secundária', corDestaque], ['cor_terciaria', 'Cor terciária', corTerciaria]];
  for (const [chave, nome, valor] of cores) {
    if (!valor?.trim()) continue;
    if (FORMATO_HEX.test(valor.trim())) escolhas[/** @type {string} */ (chave)] = valor.trim().toUpperCase();
    else problemas.push(`${nome} inválida: "${valor}", esperado o formato #RRGGBB (ex.: #1F5FD6).`);
  }
}

/** @param {RespostasDaInstalacao} respostas @param {Record<string, string>} escolhas @param {string[]} problemas @returns {void} */
function conferirPaleta(respostas, escolhas, problemas) {
  if (!respostas.paleta?.trim()) return;
  const paleta = paletaDaResposta(respostas.paleta);
  if (!paleta) {
    problemas.push(`Paleta desconhecida: "${respostas.paleta}". Escolha um número de 1 a ${ORDEM_DAS_PALETAS.length}.`);
    return;
  }
  escolhas.paleta = paleta;
  if (paleta === PALETA_PERSONALIZADA) conferirCores(respostas, escolhas, problemas);
}

/** @param {string | undefined} resposta @param {string[]} problemas @returns {string | null} o caminho, se o logo serve */
function conferirLogo(resposta, problemas) {
  const caminho = resposta?.trim();
  if (!caminho) return null;
  const problema = problemaDoLogo(caminho);
  if (problema) problemas.push(problema);
  return problema ? null : caminho;
}

/** @param {RespostasDaInstalacao} respostas @returns {EscolhasConferidas} */
function conferirEscolhas(respostas) {
  /** @type {Record<string, string>} */
  const escolhas = {};
  /** @type {string[]} */
  const problemas = [];
  const nome = respostas.nome?.trim().slice(0, TAMANHO_MAXIMO_DO_NOME);
  if (nome) escolhas.nome_clinica = nome;
  conferirPaleta(respostas, escolhas, problemas);
  return { escolhas, logo: conferirLogo(respostas.logo, problemas), problemas };
}

module.exports = { conferirEscolhas, listaDasPaletas, nomeDaPaleta, PALETA_PERSONALIZADA };
