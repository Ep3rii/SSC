const { chromium } = require('playwright-core');
const { ServidorDeTeste, SENHA_DO_ADMIN } = require('../../apoio/servidor-de-teste');

/** Canal do navegador instalado na máquina: o teste não baixa navegador próprio. */
const CANAL_DO_NAVEGADOR = process.env.SSC_NAVEGADOR || 'chrome';

/**
 * Painel real num Chrome sem janela, ligado a um servidor de teste. Guarda os erros da página:
 * qualquer erro de JavaScript ou violação de CSP faz o teste falhar.
 */
class PainelNoNavegador {
  /** @param {number} porta @param {{ variaveis?: Record<string, string> }} [opcoes] variáveis extras do servidor */
  constructor(porta, opcoes = {}) {
    this.servidor = new ServidorDeTeste(porta, opcoes);
    /** @type {string[]} */
    this.errosDaPagina = [];
  }

  /** @returns {Promise<void>} */
  async iniciar() {
    await this.servidor.iniciar();
    this.navegador = await chromium.launch({ channel: CANAL_DO_NAVEGADOR });
    this.contexto = await this.navegador.newContext({ viewport: { width: 1366, height: 768 }, locale: 'pt-BR' });
    this.pagina = await this.contexto.newPage();
    this.pagina.on('pageerror', (erro) => this.errosDaPagina.push(erro.message));
    this.pagina.on('console', (mensagem) => {
      const esperado = /status of 40[13]/.test(mensagem.text());
      if (mensagem.type() === 'error' && !esperado) this.errosDaPagina.push(mensagem.text());
    });
    this.pagina.on('dialog', (dialogo) => dialogo.accept());
  }

  /** @returns {Promise<void>} */
  async parar() {
    await this.navegador?.close();
    await this.servidor.parar();
  }

  /** TV, totem ou outra tela pública. @param {string} caminho ex.: /tv/?som=auto @returns {Promise<void>} */
  async abrirTela(caminho) {
    await this.pagina.goto(`${this.servidor.base}${caminho}`);
  }

  /** @param {string} [aba] @returns {Promise<void>} */
  async abrir(aba = '') {
    await this.pagina.goto(`${this.servidor.base}/painel/${aba ? `?aba=${aba}` : ''}`);
  }

  /**
   * Primeiro acesso já concluído pela API; entra pela tela de login.
   * @param {{ comLocaisDeExemplo?: boolean }} [opcoes] false simula a instalação nova, sem guichês e consultórios
   * @returns {Promise<void>}
   */
  async entrarComoAdmin({ comLocaisDeExemplo = true } = {}) {
    const token = await this.servidor.entrarComoAdmin();
    if (comLocaisDeExemplo) await this.servidor.cadastrarLocaisDeExemplo(token);
    await this.abrir();
    await this.pagina.fill('#form-login [name=usuario]', 'admin');
    await this.pagina.fill('#form-login [name=senha]', SENHA_DO_ADMIN);
    await this.pagina.click('#form-login button[type=submit]');
    await this.pagina.waitForSelector('#tela-app:not(.oculto) #menu button');
  }

  /** @param {string} nome texto do item do menu @returns {Promise<void>} */
  async irPara(nome) {
    await this.pagina.click(`#menu button[aria-label="${nome}"]`);
    await this.pagina.waitForSelector(`#conteudo h1:text-is("${nome}")`);
  }

  /** Escolhe uma opção num campo trocado pelo seletor do SSC. @param {string} rotulo @param {string} opcao @returns {Promise<void>} */
  async escolher(rotulo, opcao) {
    const campo = this.pagina.getByRole('button', { name: new RegExp(`^${rotulo}`) });
    // o seletor fecha ao rolar a página; o evento de rolagem chega um quadro depois, então
    // a rolagem até o campo precisa terminar antes do clique que abre o seletor
    await campo.scrollIntoViewIfNeeded();
    await this.pagina.evaluate(() => new Promise((pronto) => { requestAnimationFrame(() => requestAnimationFrame(pronto)); }));
    await campo.click();
    await this.pagina.locator('.seletor-painel .seletor-opcao', { hasText: opcao }).first().click();
  }

  /**
   * Trocar senha e Sair ficam no menu lateral, escondidos enquanto ele está recolhido.
   * @param {'trocarSenha' | 'sair'} acao
   * @returns {Promise<void>}
   */
  async clicarNoMenuDoUsuario(acao) {
    await this.pagina.locator(`.acoes-usuario [data-acao="${acao}"]`).dispatchEvent('click');
  }

  /** @param {string} texto @returns {Promise<void>} */
  async esperarAviso(texto) {
    await this.pagina.locator('.aviso', { hasText: texto }).first().waitFor();
  }
}

module.exports = { PainelNoNavegador };
