/** @import { Componentes } from './compor-componentes' */
const { gerarHashDeSenha, senhaConfere } = require('../autenticacao/hash-de-senha');
const { gerarSenhaInicial } = require('../autenticacao/primeiro-acesso');

const SENHA_PADRAO_ANTIGA = 'admin123';

/** A senha inicial só vai para o arquivo protegido, nunca para o log. @param {Componentes} componentes @returns {void} */
function criarAdministrador({ ambiente, logger, primeiroAcesso, usuarios }) {
  const senha = ambiente.senhaInicial ?? gerarSenhaInicial();
  usuarios.criar({ nome: 'Administrador', usuario: 'admin', senhaHash: gerarHashDeSenha(senha), perfil: 'admin' });
  primeiroAcesso.gravar(senha);
  logger.info('primeiro_acesso_criado', { usuario: 'admin', arquivoComASenha: primeiroAcesso.arquivo });
}

/** Até a v2.3 toda instalação começava com a mesma senha. @param {Componentes} componentes @returns {void} */
function obrigarTrocaDaSenhaPadraoAntiga({ usuarios }) {
  const comSenhaPadrao = usuarios.listarSemTrocaPendente().filter(({ senha_hash: hash }) => senhaConfere(SENHA_PADRAO_ANTIGA, hash));
  for (const { id } of comSenhaPadrao) usuarios.obrigarTrocaDeSenha(id);
}

/**
 * Guichês, consultórios e profissionais começam vazios: cada clínica cadastra os seus.
 * Os tipos de senha começam com Normal e Preferencial, que também vale para quem atualiza de versões anteriores.
 * @param {Componentes} componentes
 * @returns {void}
 */
function prepararDadosIniciais(componentes) {
  const { auditoria, tiposDeSenha, usuarios } = componentes;
  if (usuarios.contar() === 0) criarAdministrador(componentes);
  if (tiposDeSenha.contar() === 0) tiposDeSenha.criarIniciais();
  tiposDeSenha.normalizarOrdens();
  tiposDeSenha.aplicarCoresAutomaticas();
  obrigarTrocaDaSenhaPadraoAntiga(componentes);
  auditoria.encadearRegistrosAntigos();
}

module.exports = { prepararDadosIniciais };
