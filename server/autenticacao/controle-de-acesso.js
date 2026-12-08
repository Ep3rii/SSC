/** @import { Request, RequestHandler } from 'express' */
/** @import { TrilhaDeAuditoria } from '../auditoria/trilha-de-auditoria' */
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { Perfil, UsuarioDaSessao } from '../tipos' */
/** @import { RepositorioDeSessoes } from './repositorio-de-sessoes' */
const { inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');

/** @type {Record<Perfil, number>} */
const NIVEL_DO_PERFIL = { atendente: 1, gerente: 2, admin: 3 };
const PREFIXO_DO_TOKEN = 'Bearer ';

/** @param {Request} requisicao @returns {string | null} */
function tokenDaRequisicao(requisicao) {
  const cabecalho = requisicao.headers.authorization ?? '';
  return cabecalho.startsWith(PREFIXO_DO_TOKEN) ? cabecalho.slice(PREFIXO_DO_TOKEN.length) : null;
}

/** @param {Pick<UsuarioDaSessao, 'perfil'>} usuario @param {Perfil} perfilMinimo @returns {boolean} */
function temPerfil({ perfil }, perfilMinimo) {
  return NIVEL_DO_PERFIL[perfil] >= NIVEL_DO_PERFIL[perfilMinimo];
}

class ControleDeAcesso {
  /** @param {{ auditoria: TrilhaDeAuditoria, configuracoes: RepositorioDeConfiguracoes, sessoes: RepositorioDeSessoes }} dependencias */
  constructor({ auditoria, configuracoes, sessoes }) {
    this.auditoria = auditoria;
    this.configuracoes = configuracoes;
    this.sessoes = sessoes;
  }

  /** Login válido, inclusive de quem ainda precisa criar a própria senha. @returns {RequestHandler} */
  exigirLogin() {
    return (requisicao, resposta, proximo) => {
      this.autenticar(requisicao);
      proximo();
    };
  }

  /** @param {Perfil} [perfilMinimo] @returns {RequestHandler} */
  exigirPerfil(perfilMinimo = 'atendente') {
    return (requisicao, resposta, proximo) => {
      this.autenticar(requisicao);
      if (requisicao.usuario.trocar_senha) throw new ErroHttp(403, 'Defina uma nova senha para continuar.', 'TROCAR_SENHA');
      if (!temPerfil(requisicao.usuario, perfilMinimo)) throw new ErroHttp(403, `Sem permissão: esta ação exige o perfil ${perfilMinimo}.`);
      proximo();
    };
  }

  /** @param {Request} requisicao @returns {void} */
  autenticar(requisicao) {
    const token = tokenDaRequisicao(requisicao);
    const sessao = this.sessoes.buscar(token);
    if (!token || !sessao) throw new ErroHttp(401, 'Sessão expirada. Faça login novamente.');
    const segundosOcioso = Math.max(0, inteiroOuNulo(requisicao.headers['x-ssc-ocioso']) ?? 0);
    if (this.sessoes.venceuPorInatividade(sessao.ultimoUso, segundosOcioso)) this.recusarPorInatividade(requisicao, token, sessao.usuario);
    this.sessoes.registrarUso(token, segundosOcioso);
    Object.assign(requisicao, { usuario: sessao.usuario, token });
  }

  /** @param {Request} requisicao @param {string} token @param {UsuarioDaSessao} usuario @returns {never} */
  recusarPorInatividade(requisicao, token, usuario) {
    this.sessoes.encerrar(token);
    const detalhe = `sem uso por mais de ${this.configuracoes.minutosDeInatividade()} min`;
    this.auditoria.registrarDaRequisicao(requisicao, 'sessao_expirada', detalhe, usuario);
    throw new ErroHttp(401, 'Tela bloqueada por inatividade. Digite a senha para continuar.', 'INATIVIDADE');
  }
}

module.exports = { ControleDeAcesso, temPerfil, tokenDaRequisicao };
