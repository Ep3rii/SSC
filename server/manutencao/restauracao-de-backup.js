/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { ListaDeBackups } from './lista-de-backups' */
const fs = require('node:fs');
const { ErroHttp } = require('../comum/erro-http');
const { conferirBackup } = require('./lista-de-backups');

/**
 * Troca o banco em uso por um backup, sem reiniciar o servidor. Antes, guarda o estado atual como backup
 * de segurança (dá para desfazer pelo painel); se o banco restaurado não abrir, volta ao de antes.
 * O Node atende um pedido por vez neste trecho (tudo síncrono): ninguém grava no meio da troca.
 */
class RestauracaoDeBackup {
  /**
   * @param {{ banco: BancoDeDados, caminhoDoBanco: string, lista: ListaDeBackups, abrirBancoEm: (caminho: string) => BancoDeDados }} dependencias
   */
  constructor({ banco, caminhoDoBanco, lista, abrirBancoEm }) {
    this.banco = banco;
    this.caminhoDoBanco = caminhoDoBanco;
    this.lista = lista;
    this.abrirBancoEm = abrirBancoEm;
  }

  /** @param {string} nome um backup da lista @returns {{ seguranca: string }} nome da cópia do estado de antes */
  restaurar(nome) {
    const origem = this.lista.caminhoDe(nome);
    const problema = conferirBackup(origem);
    if (problema) throw new ErroHttp(400, problema);
    const seguranca = this.lista.guardarCopiaDeSeguranca();
    try {
      this.colocarNoLugar(origem);
    } catch (erro) {
      this.colocarNoLugar(this.lista.caminhoDe(seguranca));
      throw new ErroHttp(500, `A restauração falhou e o banco de antes foi mantido: ${erro instanceof Error ? erro.message : String(erro)}`);
    }
    // sessões guardadas no backup não valem: todos entram de novo
    this.banco.executar('DELETE FROM sessoes');
    return { seguranca };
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
