// O painel de guichês da TV: um bloco por local, cada um com a última senha que chamou hoje (ou nenhuma ainda).
/** @import { Configuracoes, EstiloDaTv, TvCadastrada } from '../tipos' */
/** @import { RepositorioDeLocais } from '../locais/repositorio-de-locais' */
/** @import { RepositorioDeSenhas } from '../senhas/repositorio-de-senhas' */
const { chamadaParaTv } = require('../senhas/chamada-para-tv');

/** Mais blocos que isso e a senha fica pequena demais para ler de longe. */
const MAXIMO_DE_POSTOS = 12;

/**
 * O estilo da tela: o do cadastro da TV; sem TV cadastrada, o do endereço (?estilo=); senão o de sempre.
 * @param {TvCadastrada | null} tv @param {unknown} pedido @returns {EstiloDaTv}
 */
function estiloDaTela(tv, pedido) {
  if (tv) return tv.estilo;
  return pedido === 'guiches' || pedido === 'serena' ? pedido : 'padrao';
}

/**
 * Os locais da TV (todos os ativos, se ela não escolheu), na ordem dos cadastros: guichês e depois consultórios.
 * @param {{ tv: TvCadastrada | null, locais: Pick<RepositorioDeLocais, 'listar'>, senhas: Pick<RepositorioDeSenhas, 'ultimaChamadaDoLocal'>,
 *   salvas: Configuracoes }} fontes
 * @returns {{ id: number, nome: string, chamada: object | null }[]}
 */
function postosDaTv({ tv, locais, senhas, salvas }) {
  const escolhidos = locais.listar({ incluirInativos: false }).filter((local) => !tv?.locais || tv.locais.includes(local.id));
  return escolhidos.slice(0, MAXIMO_DE_POSTOS).map((local) => {
    const senha = senhas.ultimaChamadaDoLocal(local.id);
    return { id: local.id, nome: local.nome, chamada: senha ? chamadaParaTv(senha, salvas) : null };
  });
}

module.exports = { estiloDaTela, postosDaTv };
