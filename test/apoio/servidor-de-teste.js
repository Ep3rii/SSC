const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const RAIZ_DO_PROJETO = path.join(__dirname, '..', '..');
const SENHA_INICIAL = 'Inicial-Teste-1';
const SENHA_DO_ADMIN = 'Definitiva-2026';
const PRAZO_PARA_INICIAR_MS = 20_000;

/** Servidor real em processo separado, com banco temporário: os testes só enxergam HTTP e o arquivo do banco. */
class ServidorDeTeste {
  /** @param {number} porta @param {{ variaveis?: Record<string, string> }} [opcoes] variáveis extras (ex.: SSC_REDE_SIMULADA) */
  constructor(porta, { variaveis = {} } = {}) {
    this.porta = porta;
    this.variaveis = variaveis;
    this.portaHttps = porta + 1;
    this.base = `http://127.0.0.1:${porta}`;
    this.pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-teste-'));
    this.saida = '';
  }

  /** @returns {Promise<void>} */
  async iniciar() {
    this.processo = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], {
      cwd: RAIZ_DO_PROJETO,
      env: {
        ...process.env, SSC_DATA_DIR: this.pasta, PORT: String(this.porta), HOST: '127.0.0.1',
        SSC_HTTPS: 'auto', SSC_PORTA_HTTPS: String(this.portaHttps), SSC_SENHA_INICIAL: SENHA_INICIAL,
        // testes nunca consultam o GitHub; o de atualização aponta para um servidor local
        SSC_URL_DE_ATUALIZACAO: 'desligado', ...this.variaveis,
      },
    });
    this.processo.stdout.on('data', (trecho) => { this.saida += trecho; });
    this.processo.stderr.on('data', (trecho) => { this.saida += trecho; });
    const limite = Date.now() + PRAZO_PARA_INICIAR_MS;
    while (Date.now() < limite) {
      if (await this.respondeu()) return;
      await new Promise((resolve) => { setTimeout(resolve, 100); });
    }
    throw new Error(`Servidor de teste não respondeu na porta ${this.porta} em ${PRAZO_PARA_INICIAR_MS} ms. Saída: ${this.saida}`);
  }

  /** @returns {Promise<boolean>} */
  respondeu() {
    return fetch(`${this.base}/api/config`).then((resposta) => resposta.ok, () => false);
  }

  /** @returns {Promise<void>} */
  async parar() {
    const processo = this.processo;
    if (!processo) return;
    const encerrado = new Promise((resolve) => { processo.once('exit', resolve); });
    processo.kill();
    await encerrado;
    fs.rmSync(this.pasta, { recursive: true, force: true });
  }

  /**
   * @param {string} metodo
   * @param {string} caminho
   * @param {{ corpo?: object, token?: string, cabecalhos?: Record<string, string> }} [opcoes]
   * @returns {Promise<{ status: number, corpo: any, cabecalhos: Headers, texto: string }>}
   */
  async pedir(metodo, caminho, { corpo, token, cabecalhos = {} } = {}) {
    const autorizacao = token ? { Authorization: `Bearer ${token}` } : {};
    const resposta = await fetch(this.base + caminho, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...autorizacao, ...cabecalhos },
      body: corpo && JSON.stringify(corpo),
    });
    const texto = await resposta.text();
    const ehJson = resposta.headers.get('content-type')?.includes('application/json');
    return { status: resposta.status, corpo: ehJson ? JSON.parse(texto) : null, cabecalhos: resposta.headers, texto };
  }

  /**
   * @param {string} usuario
   * @param {string} senha
   * @returns {Promise<string>}
   */
  async entrar(usuario, senha) {
    const { corpo } = await this.pedir('POST', '/api/auth/login', { corpo: { usuario, senha } });
    return corpo.token;
  }

  /** Faz o primeiro acesso completo do administrador. @returns {Promise<string>} token já liberado */
  async entrarComoAdmin() {
    // a senha definitiva primeiro: cada tentativa errada conta no limite por conta do login
    const pronto = await this.entrar('admin', SENHA_DO_ADMIN);
    if (pronto) return pronto;
    const token = await this.entrar('admin', SENHA_INICIAL);
    await this.pedir('POST', '/api/auth/trocar-senha', { token, corpo: { atual: SENHA_INICIAL, nova: SENHA_DO_ADMIN } });
    return token;
  }

  /**
   * A instalação começa sem locais: os testes que chamam senhas cadastram estes.
   * @param {string} tokenDoAdmin
   * @returns {Promise<void>}
   */
  async cadastrarLocaisDeExemplo(tokenDoAdmin) {
    const jaCadastrados = (await this.pedir('GET', '/api/locais?todos=1', { token: tokenDoAdmin })).corpo;
    if (jaCadastrados.length) return;
    for (const [nome, tipo] of [['Guichê 1', 'guiche'], ['Guichê 2', 'guiche'], ['Consultório 1', 'consultorio'], ['Consultório 2', 'consultorio']]) {
      await this.pedir('POST', '/api/locais', { token: tokenDoAdmin, corpo: { nome, tipo } });
    }
  }

  /**
   * Cria um usuário e faz o primeiro acesso dele (troca da senha provisória).
   * @param {string} tokenDoAdmin
   * @param {{ nome: string, usuario: string, perfil: 'admin' | 'gerente' | 'atendente' }} dados
   * @returns {Promise<string>} token do usuário, já liberado
   */
  async criarUsuarioPronto(tokenDoAdmin, dados) {
    const provisoria = 'Provisoria-2026';
    const senha = 'Definitiva-Teste-27';
    await this.pedir('POST', '/api/usuarios', { token: tokenDoAdmin, corpo: { ...dados, senha: provisoria, senha_confirmada: SENHA_DO_ADMIN } });
    const token = await this.entrar(dados.usuario, provisoria);
    await this.pedir('POST', '/api/auth/trocar-senha', { token, corpo: { atual: provisoria, nova: senha } });
    return token;
  }

  /**
   * Altera o banco por fora, para simular passagem do tempo ou adulteração.
   * @param {string} sql
   * @param {...(string|number)} parametros
   * @returns {void}
   */
  alterarBanco(sql, ...parametros) {
    const conexao = new DatabaseSync(path.join(this.pasta, 'ssc.db'));
    conexao.prepare(sql).run(...parametros);
    conexao.close();
  }
}

module.exports = { ServidorDeTeste, SENHA_INICIAL, SENHA_DO_ADMIN };
