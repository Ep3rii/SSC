/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { ListaDeBackups } from './lista-de-backups' */
const fs = require('node:fs');
const { ErroHttp } = require('../comum/erro-http');
const { conferirBackup } = require('./lista-de-backups');

/** @typedef {{ usuario: string, nome: string, senhaHash: string }} QuemRestaura */

/**
 * Troca o banco em uso por um backup, sem reiniciar o servidor. Antes, guarda o estado atual como backup
 * de segurança (dá para desfazer pelo painel); se o banco restaurado não abrir, volta ao de antes.
 * O Node atende um pedido por vez neste trecho (tudo síncrono): ninguém grava no meio da troca.
 */
class RestauracaoDeBackup {
  /**
   * @param {{ banco: BancoDeDados, caminhoDoBanco: string, lista: ListaDeBackups, abrirBancoEm: (caminho: string) => BancoDeDados,
   *   devolverArquivos?: (banco: BancoDeDados) => { arquivos: number, certificado: boolean } }} dependencias
   *   devolverArquivos: os logos, a mídia da TV e o certificado guardados no backup voltam para a pasta de dados
   */
  constructor({ banco, caminhoDoBanco, lista, abrirBancoEm, devolverArquivos = () => ({ arquivos: 0, certificado: false }) }) {
    this.banco = banco;
    this.devolverArquivos = devolverArquivos;
    this.caminhoDoBanco = caminhoDoBanco;
    this.lista = lista;
    this.abrirBancoEm = abrirBancoEm;
  }

  /**
   * @param {string} nome um backup da lista
   * @param {QuemRestaura} administrador quem pediu: continua entrando com a senha de agora
   * @returns {{ seguranca: string, arquivos: number, certificado: boolean }} a cópia do estado de antes e os arquivos que voltaram
   */
  restaurar(nome, administrador) {
    const origem = this.lista.caminhoDe(nome);
    const problema = conferirBackup(origem);
    if (problema) throw new ErroHttp(400, problema);
    const seguranca = this.lista.guardarCopiaDeSeguranca(`${administrador.nome} (${administrador.usuario})`);
    const desativadas = this.contasDesativadas();
    try {
      this.colocarNoLugar(origem);
    } catch (erro) {
      this.colocarNoLugar(this.lista.caminhoDe(seguranca));
      throw new ErroHttp(500, `A restauração falhou e o banco de antes foi mantido: ${erro instanceof Error ? erro.message : String(erro)}`);
    }
    // sessões guardadas no backup não valem: todos entram de novo
    this.banco.executar('DELETE FROM sessoes');
    this.manterAcesso(administrador);
    this.manterDesativadas(desativadas, administrador.usuario);
    try {
      return { seguranca, ...this.devolverArquivos(this.banco) };
    } catch (erro) {
      throw new ErroHttp(500, `O banco foi restaurado, mas os logos, a mídia da TV e o certificado não voltaram: ${erro instanceof Error ? erro.message : String(erro)}`);
    }
  }

  /**
   * Um backup antigo traz as senhas de antes (até a senha inicial da instalação): quem restaurou ficaria
   * de fora. A conta dele no banco restaurado recebe a senha de agora e volta a ser administrador ativo.
   * @param {QuemRestaura} administrador
   * @returns {void}
   */
  manterAcesso({ usuario, nome, senhaHash }) {
    const { alteradas } = this.banco.executar(
      "UPDATE usuarios SET senha_hash = ?, perfil = 'admin', ativo = 1, trocar_senha = 0 WHERE usuario = ?", senhaHash, usuario,
    );
    if (alteradas) return;
    this.banco.executar("INSERT INTO usuarios (nome, usuario, senha_hash, perfil, trocar_senha) VALUES (?, ?, ?, 'admin', 0)", nome, usuario, senhaHash);
  }

  /** @returns {string[]} os usuários desativados no banco de agora */
  contasDesativadas() {
    /** @type {{ usuario: string }[]} */
    const linhas = this.banco.buscarTodos('SELECT usuario FROM usuarios WHERE ativo = 0');
    return linhas.map(({ usuario }) => usuario);
  }

  /**
   * Quem foi desativado depois do backup (alguém que saiu da clínica) continua sem acesso: restaurar um backup antigo
   * não pode devolver a conta dele. Só quem está restaurando fica de fora da regra.
   * @param {string[]} desativadas @param {string} quemRestaura @returns {void}
   */
  manterDesativadas(desativadas, quemRestaura) {
    for (const usuario of desativadas.filter((desativada) => desativada !== quemRestaura)) {
      this.banco.executar('UPDATE usuarios SET ativo = 0 WHERE usuario = ?', usuario);
    }
  }

  /** @param {string} origem @returns {void} */
  colocarNoLugar(origem) {
    // na volta ao banco de antes (falha), a conexão já foi fechada na primeira tentativa
    if (this.banco.conexao.isOpen) this.banco.conexao.close();
    const temporario = `${this.caminhoDoBanco}.restaurando`;
    fs.copyFileSync(origem, temporario);
    // o diário (WAL) do banco antigo não pode ser aplicado sobre o restaurado
    for (const sufixo of ['-wal', '-shm']) fs.rmSync(`${this.caminhoDoBanco}${sufixo}`, { force: true });
    fs.renameSync(temporario, this.caminhoDoBanco);
    this.banco.trocarConexao(this.abrirBancoEm(this.caminhoDoBanco).conexao);
  }
}

module.exports = { RestauracaoDeBackup };
