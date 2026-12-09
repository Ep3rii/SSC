// Paletas prontas da aparência, em três cores:
// - primária ("principal"): títulos, textos, menu e fundos escuros (a Marinho do SSC); tinge também os neutros;
// - secundária ("destaque"): botões, seleções e senhas preferenciais (o Verde-água do SSC);
// - terciária: chamadas, senha normal, links e anel de foco (o Azul Chamada do SSC).
// As chaves "principal" e "destaque" são as de antes das três cores: instalações antigas continuam valendo.
// Todas passam no contraste mínimo sem ajuste (ver test/unidade/tema-da-clinica.test.js).

/** @typedef {{ nome: string, principal: string, destaque: string, terciaria: string }} PaletaPronta */

const PALETA_PADRAO = 'ssc';
const PALETA_PERSONALIZADA = 'personalizada';

/** @type {Record<string, PaletaPronta>} */
const PALETAS_PRONTAS = {
  ssc: { nome: 'SSC (padrão)', principal: '#0B2A4A', destaque: '#0FA08A', terciaria: '#1F5FD6' },
  oceano: { nome: 'Oceano', principal: '#0B3A44', destaque: '#0E7C86', terciaria: '#2456A6' },
  verde: { nome: 'Verde saúde', principal: '#0E3B2E', destaque: '#2E8B57', terciaria: '#1F6F8B' },
  vinho: { nome: 'Vinho', principal: '#4A0B1F', destaque: '#B0264F', terciaria: '#8C5A0F' },
  grafite: { nome: 'Grafite', principal: '#1F2933', destaque: '#3E6E8E', terciaria: '#4F5B93' },
  violeta: { nome: 'Violeta', principal: '#2E1A4A', destaque: '#6B3FA0', terciaria: '#A03F7A' },
  terracota: { nome: 'Terracota', principal: '#3B2317', destaque: '#B5552B', terciaria: '#2F6F6A' },
};

const PALETAS_ACEITAS = [...Object.keys(PALETAS_PRONTAS), PALETA_PERSONALIZADA];

module.exports = { PALETAS_PRONTAS, PALETAS_ACEITAS, PALETA_PADRAO, PALETA_PERSONALIZADA };
