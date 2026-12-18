/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { ItemDeBackup, Relogio } from '../tipos' */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { ErroHttp } = require('../comum/erro-http');
const { dataHoraLocal } = require('../comum/data-hora-local');
const { copiarBancoPara } = require('./copiar-banco');
const { decifrarConteudo, ehCifrado } = require('./backup-cifrado');

// Nomes na pasta de backups: o diário (ssc-AAAA-MM-DD.db, apagado depois do prazo pelo BackupDiario) e os
// feitos pelo painel, que ficam até alguém apagar: ssc-AAAA-MM-DD-HHMMSS[-N]-<tipo>.db (N quando já existe
// um no mesmo segundo: uma cópia nunca sobrescreve outra).
const BACKUP_DIARIO = /^ssc-\d{4}-\d{2}-\d{2}\.db$/;
const BACKUP_DO_PAINEL = /^ssc-\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?-(manual|antes-da-restauracao|antes-da-atualizacao|enviado)\.db$/;
const TIPO_DO_SUFIXO = { manual: 'manual', 'antes-da-restauracao': 'seguranca', 'antes-da-atualizacao': 'atualizacao', enviado: 'enviado' };
/** Tabelas sem as quais o arquivo não é um banco do SSC. */
const TABELAS_ESSENCIAIS = ['usuarios', 'config', 'locais', 'senhas', 'auditoria'];
const CABECALHO_DO_SQLITE = 'SQLite format 3\u0000';
/** Quem fez cada backup do painel: fica ao lado dos arquivos, e não no banco, para sobreviver a uma restauração. */
const ARQUIVO_DE_AUTORES = 'autores.json';

/**
 * Confere sem alterar o arquivo: cabeçalho do SQLite, integridade, tabelas do SSC e um administrador ativo.
 * @param {string} caminho
 * @returns {string | null} o problema, ou null se o backup serve
 */
function conferirBackup(caminho) {
  const cabecalho = Buffer.alloc(16);
  const descritor = fs.openSync(caminho, 'r');
  fs.readSync(descritor, cabecalho, 0, 16, 0);
  fs.closeSync(descritor);
  if (cabecalho.toString('latin1') !== CABECALHO_DO_SQLITE) return 'O arquivo não é um banco do SSC (esperado um backup .db do SSC).';
  const conexao = new DatabaseSync(caminho, { readOnly: true });
  try {
    const integridade = /** @type {{ integrity_check: string }} */ (conexao.prepare('PRAGMA integrity_check').get());
    if (integridade.integrity_check !== 'ok') return `O backup está danificado (verificação do SQLite: ${integridade.integrity_check.slice(0, 80)}).`;
    const tabelas = conexao.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(({ name }) => String(name));
    const faltando = TABELAS_ESSENCIAIS.filter((tabela) => !tabelas.includes(tabela));
    if (faltando.length) return `O arquivo não é um banco do SSC: faltam as tabelas ${faltando.join(', ')}.`;
    const administradores = /** @type {{ total: number }} */ (conexao.prepare("SELECT COUNT(*) AS total FROM usuarios WHERE perfil = 'admin' AND ativo = 1").get());
    return administradores.total ? null : 'O backup não tem nenhum administrador ativo: depois de restaurado, ninguém conseguiria entrar.';
  } catch (erro) {
    return `O arquivo não é um banco do SSC (${erro instanceof Error ? erro.message : String(erro)}).`;
  } finally {
    conexao.close();
  }
}

/** Backups da pasta de backups: lista, cópia na hora, cópia de segurança e arquivo enviado pelo painel. */
class ListaDeBackups {
  /**
   * @param {{ banco: BancoDeDados, pasta: string, relogio: Relogio, completar?: (copia: string) => void }} dependencias
   *   completar: põe na cópia os arquivos da clínica (logos, mídia da TV, certificado)
   */
  constructor({ banco, pasta, relogio, completar = () => {} }) {
    this.banco = banco;
    this.completar = completar;
    this.pasta = pasta;
    this.relogio = relogio;
  }

  /** @returns {ItemDeBackup[]} do mais novo ao mais antigo */
  listar() {
    if (!fs.existsSync(this.pasta)) return [];
    const autores = this.lerAutores();
    return fs.readdirSync(this.pasta).filter((nome) => BACKUP_DIARIO.test(nome) || BACKUP_DO_PAINEL.test(nome))
      .map((nome) => {
        const { size, mtime } = fs.statSync(path.join(this.pasta, nome));
        const sufixo = /** @type {keyof typeof TIPO_DO_SUFIXO | undefined} */ (nome.match(BACKUP_DO_PAINEL)?.[1]);
        /** @type {ItemDeBackup['tipo']} */
        const tipo = sufixo ? /** @type {ItemDeBackup['tipo']} */ (TIPO_DO_SUFIXO[sufixo]) : 'automatico';
        return { nome, tipo, criadoEm: mtime.toISOString(), tamanho: size, autor: autores[nome] ?? null };
      })
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm) || b.nome.localeCompare(a.nome));
  }

  /** Só nomes da lista: nada de "../" chegando a outros arquivos. @param {string} nome @returns {string} */
  caminhoDe(nome) {
    const valido = BACKUP_DIARIO.test(nome) || BACKUP_DO_PAINEL.test(nome);
    const caminho = path.join(this.pasta, path.basename(String(nome)));
    if (!valido || !fs.existsSync(caminho)) throw new ErroHttp(404, `Backup não encontrado: "${String(nome).slice(0, 60)}".`);
    return caminho;
  }

  /** @param {string} sufixo @returns {string} nome do arquivo novo */
  nomeNovo(sufixo) {
    fs.mkdirSync(this.pasta, { recursive: true, mode: 0o700 });
    const [data, hora] = dataHoraLocal(this.relogio()).split(' ');
    const base = `ssc-${data}-${hora.replaceAll(':', '')}`;
    let nome = `${base}-${sufixo}.db`;
    for (let numero = 2; fs.existsSync(path.join(this.pasta, nome)); numero++) nome = `${base}-${numero}-${sufixo}.db`;
    return nome;
  }

  /** @returns {Record<string, string>} nome do arquivo → "Nome (usuario)" */
  lerAutores() {
    try {
      return JSON.parse(fs.readFileSync(path.join(this.pasta, ARQUIVO_DE_AUTORES), 'utf8'));
    } catch {
      return {};
    }
  }

  /** Guarda quem fez; os arquivos que já saíram da pasta saem também da lista. @param {string} nome @param {string | null} autor @returns {void} */
  registrarAutor(nome, autor) {
    if (!autor) return;
    const existentes = new Set(fs.readdirSync(this.pasta));
    const autores = Object.fromEntries(Object.entries(this.lerAutores()).filter(([arquivo]) => existentes.has(arquivo)));
    autores[nome] = autor.slice(0, 120);
    fs.writeFileSync(path.join(this.pasta, ARQUIVO_DE_AUTORES), JSON.stringify(autores, null, 1), { mode: 0o600 });
  }

  /** @param {string} sufixo @param {string | null} autor @returns {string} */
  copiarBancoAtual(sufixo, autor) {
    const nome = this.nomeNovo(sufixo);
    copiarBancoPara(this.banco, path.join(this.pasta, nome), this.completar);
    this.registrarAutor(nome, autor);
    return nome;
  }

  /** @param {string | null} [autor] "Nome (usuario)" de quem pediu @returns {string} */
  fazerManual(autor = null) {
    return this.copiarBancoAtual('manual', autor);
  }

  /** O estado de antes de uma restauração, para poder desfazê-la. @param {string | null} [autor] @returns {string} */
  guardarCopiaDeSeguranca(autor = null) {
    return this.copiarBancoAtual('antes-da-restauracao', autor);
  }

  /**
   * @param {Buffer} conteudo um backup, ou uma cópia cifrada (com a senha dela)
   * @param {string | null} [autor] @param {string} [senhaDaCopia] a senha de uma cópia protegida
   * @returns {string} nome guardado na lista
   */
  guardarEnviado(conteudo, autor = null, senhaDaCopia = '') {
    if (ehCifrado(conteudo)) {
      if (!senhaDaCopia) throw new ErroHttp(400, 'Esta é uma cópia protegida com senha: informe a senha da cópia.');
      return this.guardarEnviado(decifrarConteudo(conteudo, senhaDaCopia), autor);
    }
    const nome = this.nomeNovo('enviado');
    const destino = path.join(this.pasta, nome);
    const temporario = `${destino}.tmp`;
    fs.writeFileSync(temporario, conteudo, { mode: 0o600 });
    const problema = conteudo.length < 16 ? 'O arquivo não é um banco do SSC (esperado um backup .db do SSC).' : conferirBackup(temporario);
    if (problema) {
      fs.rmSync(temporario, { force: true });
      throw new ErroHttp(400, problema);
    }
    fs.renameSync(temporario, destino);
    this.registrarAutor(nome, autor);
    return nome;
  }

  /** @param {string} nome um da lista (o caminho é conferido por caminhoDe) @returns {void} */
  apagar(nome) {
    fs.rmSync(this.caminhoDe(nome));
  }

  /**
   * LGPD: os backups feitos pelo painel guardam os pacientes como estavam; passado o prazo de retenção, saem junto
   * com a anonimização do banco. Os diários já saem pelo prazo próprio (BackupDiario).
   * @param {Date} limite os criados antes disto saem @returns {string[]} os nomes apagados
   */
  apagarDoPainelAnterioresA(limite) {
    const vencidos = this.listar().filter(({ nome, criadoEm }) => BACKUP_DO_PAINEL.test(nome) && new Date(criadoEm) < limite).map(({ nome }) => nome);
    vencidos.forEach((nome) => this.apagar(nome));
    return vencidos;
  }
}

module.exports = { ListaDeBackups, conferirBackup };
