/** @import { ParPem } from '../tipos' */
const fs = require('node:fs');
const path = require('node:path');

/** Guarda pares certificado/chave na pasta de dados; as chaves só o serviço lê. */
class CofreDeCertificados {
  /** @param {{ pasta: string }} dependencias */
  constructor({ pasta }) {
    this.pasta = pasta;
    fs.mkdirSync(pasta, { recursive: true, mode: 0o700 });
  }

  /** @param {string} nome ex.: "ac" para ac.crt e ac.key @returns {ParPem | null} */
  ler(nome) {
    const { certificado, chave } = this.arquivos(nome);
    if (!fs.existsSync(certificado) || !fs.existsSync(chave)) return null;
    return { certificado: fs.readFileSync(certificado, 'utf8'), chave: fs.readFileSync(chave, 'utf8') };
  }

  /** @param {string} nome @param {ParPem} par @returns {ParPem} */
  guardar(nome, par) {
    const { certificado, chave } = this.arquivos(nome);
    fs.writeFileSync(chave, par.chave, { mode: 0o600 });
    fs.writeFileSync(certificado, par.certificado, { mode: 0o644 });
    return par;
  }

  /** @param {string} nome @returns {{ certificado: string, chave: string }} caminhos */
  arquivos(nome) {
    return { certificado: path.join(this.pasta, `${nome}.crt`), chave: path.join(this.pasta, `${nome}.key`) };
  }
}

module.exports = { CofreDeCertificados };
