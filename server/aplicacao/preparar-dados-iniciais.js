/** @import { Componentes } from './compor-componentes' */
const { gerarHashDeSenha, senhaConfere } = require('../autenticacao/hash-de-senha');
const { gerarSenhaInicial } = require('../autenticacao/primeiro-acesso');

const SENHA_PADRAO_ANTIGA = 'admin123';
/** @type {{ nome: string, tipo: 'guiche' | 'consultorio' }[]} */
const LOCAIS_INICIAIS = [
  { nome: 'Guichê 1', tipo: 'guiche' }, { nome: 'Guichê 2', tipo: 'guiche' },
  { nome: 'Consultório 1', tipo: 'consultorio' }, { nome: 'Consultório 2', tipo: 'consultorio' },
];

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

/** @param {Componentes} componentes @returns {void} */
function prepararDadosIniciais(componentes) {
  const { auditoria, locais, usuarios } = componentes;
  if (usuarios.contar() === 0) criarAdministrador(componentes);
  if (locais.contar() === 0) LOCAIS_INICIAIS.forEach((local) => locais.criar({ ...local, profissional: null, ativo: 1 }));
  obrigarTrocaDaSenhaPadraoAntiga(componentes);
  auditoria.encadearRegistrosAntigos();
}

module.exports = { prepararDadosIniciais };
