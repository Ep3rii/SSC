// Cores que a clínica pode dar a cada tipo de senha (botão do totem, marcador no painel, barra na TV).
// Lista fechada, e não cor livre: o texto branco do botão precisa continuar legível para quem enxerga
// pouco (contraste de pelo menos 4,5:1, conferido em test/unidade/tema-da-clinica.test.js).
// Sem cor escolhida, vale a automática: azul para comuns, cor de destaque da clínica para preferenciais.

/** @type {{ cor: string, nome: string }[]} */
const CORES_DOS_TIPOS = [
  { cor: '#1F5FD6', nome: 'Azul' },
  { cor: '#0A7D6B', nome: 'Verde' },
  { cor: '#0E7C86', nome: 'Turquesa' },
  { cor: '#6B3FA0', nome: 'Roxo' },
  { cor: '#B0264F', nome: 'Vinho' },
  { cor: '#B45309', nome: 'Laranja' },
  { cor: '#3E5C76', nome: 'Grafite' },
  { cor: '#0B2A4A', nome: 'Marinho' },
];

module.exports = { CORES_DOS_TIPOS };
