/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { Relogio } from '../tipos' */
const fs = require('node:fs');
const path = require('node:path');
const { dataLocal } = require('../comum/data-hora-local');
const { copiarBancoPara } = require('./copiar-banco');

const ARQUIVO_DE_BACKUP = /^ssc-(\d{4}-\d{2}-\d{2})\.db$/;

class BackupDiario {
  /**
   * @param {{ banco: BancoDeDados, pasta: string, diasMantidos: number, relogio: Relogio, completar?: (copia: string) => void }} dependencias
   *   completar: põe na cópia os arquivos da clínica (logos, mídia da TV, certificado)
   */
  constructor({ banco, pasta, diasMantidos, relogio, completar = () => {} }) {
    this.banco = banco;
    this.completar = completar;
    this.pasta = pasta;
    this.diasMantidos = diasMantidos;
    this.relogio = relogio;
  }

  /** @returns {string | null} nome do arquivo criado, ou null se o de hoje já existe */
  fazerSeFaltar() {
    fs.mkdirSync(this.pasta, { recursive: true, mode: 0o700 });
    const nome = `ssc-${dataLocal(this.relogio())}.db`;
    if (this.listarArquivos().includes(nome)) return null;
    copiarBancoPara(this.banco, path.join(this.pasta, nome), this.completar);
    for (const antigo of this.listarArquivos().slice(0, -this.diasMantidos)) fs.rmSync(path.join(this.pasta, antigo), { force: true });
    return nome;
  }

  /** @returns {string | null} AAAA-MM-DD */
  dataDoUltimo() {
    return this.listarArquivos().at(-1)?.match(ARQUIVO_DE_BACKUP)?.[1] ?? null;
  }

  /** @returns {string[]} do mais antigo ao mais novo */
  listarArquivos() {
    if (!fs.existsSync(this.pasta)) return [];
    return fs.readdirSync(this.pasta).filter((nome) => ARQUIVO_DE_BACKUP.test(nome)).sort();
  }
}

module.exports = { BackupDiario };
