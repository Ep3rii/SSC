// Metas dos Relatórios: a cor de alerta de um indicador depende de uma meta definida pela clínica, e não só de o
// número ser alto. Todas opcionais (vazio = sem meta). Gerente e administrador definem, na própria tela.
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { CorpoDaRequisicao, MetasDoRelatorio } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

/** [campo, chave nas configurações, nome, limite] */
const METAS = /** @type {const} */ ([
  ['espera_recepcao', 'meta_espera_recepcao', 'Espera na recepção (minutos)', 600],
  ['espera_consultorio', 'meta_espera_consultorio', 'Espera no consultório (minutos)', 600],
  ['fila', 'meta_fila', 'Pessoas aguardando na fila', 999],
  ['faltas', 'meta_faltas', 'Taxa de faltas (%)', 100],
]);
const CHAVES_DAS_METAS = METAS.map(([, chave]) => chave);

/** @param {RepositorioDeConfiguracoes} configuracoes @returns {MetasDoRelatorio} */
function lerMetas(configuracoes) {
  return /** @type {MetasDoRelatorio} */ (/** @type {unknown} */ (Object.fromEntries(METAS.map(([campo, chave]) => {
    const valor = configuracoes.lerValor(chave);
    return [campo, valor ? Number(valor) : null];
  }))));
}

/** @param {CorpoDaRequisicao} corpo @returns {Record<string, string>} chave → valor a gravar ('' = sem meta) */
function validarMetas(corpo) {
  return Object.fromEntries(METAS.map(([campo, chave, nome, limite]) => {
    const valor = corpo[campo];
    if (valor === undefined || valor === null || valor === '') return [chave, ''];
    const numero = Number(valor);
    if (!Number.isInteger(numero) || numero < 1 || numero > limite) {
      throw new ErroHttp(400, `Meta inválida em "${nome}": recebido "${String(valor).slice(0, 20)}", esperado um número inteiro de 1 a ${limite} (ou vazio).`);
    }
    return [chave, String(numero)];
  }));
}

module.exports = { CHAVES_DAS_METAS, lerMetas, validarMetas };
