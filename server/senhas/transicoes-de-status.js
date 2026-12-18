/** @import { Senha, StatusDaSenha } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

/**
 * Para onde cada situação pode ir pelo painel. Finalizada não volta (o atendimento aconteceu e já está nos
 * relatórios); ausente e cancelada voltam à fila pelo "Desfazer"; "em atendimento" só depois de chamada. Chamar
 * (aguardando → chamada) tem rota própria, que confere o local.
 * @type {Record<StatusDaSenha, StatusDaSenha[]>}
 */
const TRANSICOES = {
  aguardando: ['finalizada', 'ausente', 'cancelada'],
  chamada: ['aguardando', 'em_atendimento', 'finalizada', 'ausente', 'cancelada'],
  em_atendimento: ['aguardando', 'finalizada', 'ausente', 'cancelada'],
  ausente: ['aguardando', 'cancelada'],
  cancelada: ['aguardando'],
  finalizada: [],
};

/** @type {Record<StatusDaSenha, string>} */
const ROTULOS = {
  aguardando: 'aguardando', chamada: 'chamada', em_atendimento: 'em atendimento', finalizada: 'finalizada', ausente: 'ausente', cancelada: 'cancelada',
};

/** @param {Senha} senha @param {StatusDaSenha} novo @returns {void} lança 409 com as situações possíveis */
function exigirTransicao({ codigo, status }, novo) {
  const possiveis = TRANSICOES[status] ?? [];
  if (possiveis.includes(novo)) return;
  const destinos = possiveis.length ? `pode passar a ${possiveis.map((destino) => ROTULOS[destino]).join(', ')}` : 'não muda mais';
  throw new ErroHttp(409, `A senha ${codigo} está ${ROTULOS[status] ?? status} e não pode passar a ${ROTULOS[novo] ?? novo} (${destinos}).`);
}

module.exports = { exigirTransicao };
