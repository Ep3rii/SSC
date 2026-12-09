// Paletas prontas da aparência. "principal" é a cor de títulos, menu e fundos escuros (a Marinho do SSC);
// "destaque" é a de botões, seleções e senhas preferenciais (o Verde-água do SSC).
// Todas passam no contraste mínimo sem ajuste (ver test/unidade/tema-da-clinica.test.js).

/** @typedef {{ nome: string, principal: string, destaque: string }} PaletaPronta */

const PALETA_PADRAO = 'ssc';
const PALETA_PERSONALIZADA = 'personalizada';

/** @type {Record<string, PaletaPronta>} */
const PALETAS_PRONTAS = {
  ssc: { nome: 'SSC (padrão)', principal: '#0B2A4A', destaque: '#0FA08A' },
  oceano: { nome: 'Oceano', principal: '#0B3A44', destaque: '#0E7C86' },
  verde: { nome: 'Verde saúde', principal: '#0E3B2E', destaque: '#2E8B57' },
  vinho: { nome: 'Vinho', principal: '#4A0B1F', destaque: '#B0264F' },
  grafite: { nome: 'Grafite', principal: '#1F2933', destaque: '#3E6E8E' },
  violeta: { nome: 'Violeta', principal: '#2E1A4A', destaque: '#6B3FA0' },
  terracota: { nome: 'Terracota', principal: '#3B2317', destaque: '#B5552B' },
};

const PALETAS_ACEITAS = [...Object.keys(PALETAS_PRONTAS), PALETA_PERSONALIZADA];

module.exports = { PALETAS_PRONTAS, PALETAS_ACEITAS, PALETA_PADRAO, PALETA_PERSONALIZADA };
