/** @import { RepositorioDeUsuarios } from '../usuarios/repositorio-de-usuarios' */
/** @import { Usuario } from '../tipos' */
/** @import { LimiteDeTentativas } from './limite-de-tentativas' */
const crypto = require('node:crypto');
const { ErroHttp } = require('../comum/erro-http');
const { gerarHashDeSenha, senhaConfere } = require('./hash-de-senha');
const { comPlural } = require('../comum/plural');

class ServicoDeLogin {
  /** @param {{ limiteDeTentativas: LimiteDeTentativas, usuarios: RepositorioDeUsuarios }} dependencias */
  constructor({ limiteDeTentativas, usuarios }) {
    this.limiteDeTentativas = limiteDeTentativas;
    this.usuarios = usuarios;
    // com usuário inexistente o login leva o mesmo tempo, sem revelar quais usuários existem
    this.hashFicticio = gerarHashDeSenha(crypto.randomBytes(16).toString('hex'));
  }

  /** @param {string} ip @param {string} nomeDeUsuario @returns {void} */
  exigirLiberado(ip, nomeDeUsuario) {
    const segundos = this.limiteDeTentativas.segundosBloqueado(ip, nomeDeUsuario);
    if (segundos > 0) throw new ErroHttp(429, `Muitas tentativas. Aguarde ${comPlural(Math.ceil(segundos / 60), 'minuto', 'minutos')}.`);
  }

  /** @param {string} ip @param {string} nomeDeUsuario @param {string} senha @returns {Usuario | null} */
  conferir(ip, nomeDeUsuario, senha) {
    const usuario = this.usuarios.buscarAtivoPorNome(nomeDeUsuario);
    const confere = senhaConfere(senha, usuario?.senha_hash ?? this.hashFicticio);
    if (!usuario || !confere) return null;
    this.limiteDeTentativas.esquecerFalhas(ip, nomeDeUsuario);
    return usuario;
  }
}

module.exports = { ServicoDeLogin };
