const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const LETRAS_SEM_CONFUSAO = 'abcdefghjkmnpqrstuvwxyz';
const NUMEROS_SEM_CONFUSAO = '23456789';
const CARACTERES = LETRAS_SEM_CONFUSAO + LETRAS_SEM_CONFUSAO.toUpperCase() + NUMEROS_SEM_CONFUSAO;

/** @returns {string} */
function sortearBlocoDeQuatro() {
  return Array.from({ length: 4 }, () => CARACTERES[crypto.randomInt(CARACTERES.length)]).join('');
}

/** @returns {string} 3 blocos de 4 (~68 bits), sempre com letras e números */
function gerarSenhaInicial() {
  const senha = [sortearBlocoDeQuatro(), sortearBlocoDeQuatro(), sortearBlocoDeQuatro()].join('-');
  return /[a-z]/i.test(senha) && /\d/.test(senha) ? senha : gerarSenhaInicial();
}

/** Guarda a senha inicial num arquivo que só administradores leem, até o admin criar a própria senha. */
class PrimeiroAcesso {
  /** @param {{ pastaDeDados: string }} dependencias */
  constructor({ pastaDeDados }) {
    this.arquivo = path.join(pastaDeDados, 'PRIMEIRO-ACESSO.txt');
  }

  /** Os instaladores leem a linha "Senha inicial: " deste arquivo. @param {string} senha @returns {void} */
  gravar(senha) {
    const texto = [
      'SSC - Sistema de Senhas de Consultórios/Clínicas',
      'PRIMEIRO ACESSO DO ADMINISTRADOR',
      '',
      'Usuário: admin',
      `Senha inicial: ${senha}`,
      '',
      'Abra o painel (http://IP-DO-SERVIDOR:3000/painel), entre com estes dados e crie a sua senha.',
      'Este arquivo é apagado automaticamente quando a senha for trocada.',
      '',
    ].join('\r\n');
    fs.writeFileSync(this.arquivo, texto, { mode: 0o600 });
  }

  /** @returns {boolean} */
  estaPendente() {
    return fs.existsSync(this.arquivo);
  }

  /** @returns {void} */
  concluir() {
    fs.rmSync(this.arquivo, { force: true });
  }
}

module.exports = { PrimeiroAcesso, gerarSenhaInicial };
