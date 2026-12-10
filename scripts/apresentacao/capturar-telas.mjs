// Capturas de apresentação (README e GitHub Pages): sobe um servidor de teste com uma clínica fictícia, abre as
// telas no Chrome instalado e grava as imagens em site/imagens. Rodar a cada versão que mude o visual:
//   npm run capturar-telas
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataIso, diaRelativo, semearHistorico } from './historico-de-exemplo.mjs';

/** @typedef {import('playwright-core').Page} Pagina */
/** @typedef {{ id: number, nome: string, tipo: string, letra: string }} Registro um local, profissional, tipo de senha ou senha */
/**
 * O que este script usa do apoio dos testes do navegador (test/navegador/apoio): o apoio é conferido pelos testes,
 * e não pelo tsc dos scripts, por isso entra pelo require, com este formato.
 * @typedef {{
 *   servidor: { base: string, pasta: string, entrarComoAdmin(): Promise<string>, cadastrarLocaisDeExemplo(token: string): Promise<void>,
 *     pedir(metodo: string, caminho: string, opcoes: { token?: string, corpo?: object }): Promise<{ status: number, corpo: unknown }> },
 *   contexto?: import('playwright-core').BrowserContext, pagina?: Pagina, errosDaPagina: string[],
 *   iniciar(): Promise<void>, parar(): Promise<void>, entrarComoAdmin(opcoes?: { comLocaisDeExemplo?: boolean }): Promise<void>,
 *   irPara(nome: string): Promise<void>, escolher(rotulo: string, opcao: string): Promise<void>
 * }} Painel
 */
/** @type {{ PainelNoNavegador: new (porta: number) => Painel }} */
const { PainelNoNavegador } = createRequire(import.meta.url)('../../test/navegador/apoio/painel-no-navegador.js');
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SAIDA = path.join(RAIZ, 'site', 'imagens');
const PORTA = 4481;
const PAINEL = { width: 1440, height: 900 };
const PACIENTES = ['Maria Oliveira', 'João Pereira', 'Carla Mendes', 'Pedro Alves', 'Luiza Rocha', 'Rafael Costa', 'Beatriz Nunes', 'Tiago Moreira'];

/** @typedef {(metodo: string, caminho: string, corpo?: object) => Promise<unknown>} Pedir */

/** @param {number} ms @returns {Promise<void>} */
const esperar = (ms) => new Promise((resolver) => { setTimeout(resolver, ms); });

/** Logo fictício (símbolo sem nome, para o nome da clínica não aparecer duas vezes). @param {string} cor @returns {Buffer} */
const logoFicticio = (cor) => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">'
  + `<circle cx="40" cy="40" r="38" fill="${cor}"/><path d="M33 18h14v15h15v14H47v15H33V47H18V33h15z" fill="#fff"/></svg>`);

/** @param {Painel} painel @param {string} token @returns {Pedir} */
function criarPedir(painel, token) {
  return async (metodo, caminho, corpo) => {
    const resposta = await painel.servidor.pedir(metodo, caminho, { token, corpo });
    if (resposta.status >= 400) throw new Error(`${metodo} ${caminho} respondeu ${resposta.status}: ${JSON.stringify(resposta.corpo)}`);
    return resposta.corpo;
  };
}

/** Clínica Exemplo: locais, tipo Exames, dois profissionais e 60 dias de histórico. @param {Painel} painel @param {string} token @param {Pedir} pedir */
async function prepararClinica(painel, token, pedir) {
  await pedir('PUT', '/api/admin/config', { nome_clinica: 'Clínica Exemplo' });
  await painel.servidor.cadastrarLocaisDeExemplo(token);
  await pedir('POST', '/api/tipos-de-senha', { nome: 'Exames', letra: 'E', descricao: 'Coleta e entrega de resultados' });
  const locais = /** @type {Registro[]} */ (await pedir('GET', '/api/locais'));
  const guiche = locais.find((local) => local.nome === 'Guichê 1');
  const consultorio = locais.find((local) => local.nome === 'Consultório 2');
  const outroConsultorio = locais.find((local) => local.tipo === 'consultorio' && local !== consultorio);
  if (!guiche || !consultorio || !outroConsultorio) throw new Error('Os locais de exemplo mudaram: esperado Guichê 1, Consultório 1 e Consultório 2.');
  const ana = /** @type {Registro} */ (await pedir('POST', '/api/profissionais', { nome: 'Dra. Ana Souza', especialidade: 'Clínica geral', consultorio_id: consultorio.id }));
  const bruno = /** @type {Registro} */ (await pedir('POST', '/api/profissionais', { nome: 'Dr. Bruno Lima', especialidade: 'Pediatria', consultorio_id: outroConsultorio.id }));
  const tipos = /** @type {Registro[]} */ (await pedir('GET', '/api/tipos-de-senha'));
  const porLetra = (/** @type {string} */ letra) => tipos.find((tipo) => tipo.letra === letra) ?? tipos[0];
  semearHistorico(painel.servidor.pasta, { tipos: ['N', 'P', 'E'].map(porLetra), guiche: guiche.id, consultorio: consultorio.id, profissional: ana.id });
  return { guiche, consultorio, profissionais: [ana.id, bruno.id], porLetra };
}

/** Consultas de hoje e dos próximos dias úteis. @param {Pedir} pedir @param {number[]} profissionais */
async function marcarConsultas(pedir, [ana, bruno]) {
  const horarios = [...['08:00', '08:30', '09:00', '10:00', '10:30'].map((hora) => [ana, hora]), ...['08:30', '09:30', '14:00', '15:00'].map((hora) => [bruno, hora])];
  const dias = [0, 1, 2, 5, 6].map(diaRelativo).filter((dia) => dia.getDay() !== 0 && dia.getDay() !== 6);
  const consultas = dias.flatMap((dia) => horarios.map(([profissional, hora]) => ({ profissional_id: profissional, data: dataIso(dia), hora })));
  for (const [numero, consulta] of consultas.entries()) await pedir('POST', '/api/agendamentos', { paciente: PACIENTES[numero % PACIENTES.length], ...consulta });
}

/**
 * A fila de agora: senhas na recepção, duas chamadas no guichê e uma no consultório.
 * @param {Pedir} pedir @param {Awaited<ReturnType<typeof prepararClinica>>} clinica
 */
async function montarFila(pedir, { guiche, consultorio, porLetra }) {
  for (const letra of ['N', 'P', 'E', 'N', 'N', 'E', 'P', 'N', 'N']) await pedir('POST', '/api/senhas', { fila: 'recepcao', tipo_id: porLetra(letra).id });
  await pedir('POST', '/api/senhas/proxima', { local_id: guiche.id });
  await pedir('POST', '/api/senhas/proxima', { local_id: guiche.id });
  const senha = /** @type {Registro} */ (await pedir('POST', '/api/senhas', { fila: 'consultorio', paciente: 'Maria Oliveira Santos', consultorio_id: consultorio.id }));
  await pedir('POST', `/api/senhas/${senha.id}/chamar`, { local_id: consultorio.id });
}

/** @param {Painel} painel @param {string} caminho @param {{ width: number, height: number }} tamanho @param {string} esperarPor @returns {Promise<Pagina>} */
async function abrirTelaPublica(painel, caminho, tamanho, esperarPor) {
  if (!painel.contexto) throw new Error('O navegador não foi iniciado.');
  const pagina = await painel.contexto.newPage();
  await pagina.setViewportSize(tamanho);
  await pagina.goto(`${painel.servidor.base}${caminho}`);
  await pagina.waitForSelector(esperarPor);
  await esperar(1500);
  return pagina;
}

/** @param {Pagina} pagina @param {string} nome @returns {Promise<void>} */
async function fotografar(pagina, nome) {
  // como texto: o código roda na página, onde há document (este script não tem os tipos do navegador)
  await pagina.evaluate("document.querySelectorAll('.aviso').forEach((aviso) => aviso.remove())");
  await pagina.screenshot({ path: path.join(SAIDA, nome) });
}

/** Atendimento, Agenda, Relatórios e o modo escuro. @param {Painel} painel @param {number} guiche */
async function capturarPainel(painel, guiche) {
  const pagina = /** @type {Pagina} */ (painel.pagina);
  await pagina.addInitScript(`localStorage.setItem('ssc_local', '${guiche}')`);
  await pagina.setViewportSize(PAINEL);
  await painel.entrarComoAdmin({ comLocaisDeExemplo: false });
  await painel.irPara('Atendimento');
  await esperar(1200);
  await pagina.mouse.move(PAINEL.width - 100, PAINEL.height - 40);
  await fotografar(pagina, 'painel.png');
  await painel.irPara('Agenda');
  await esperar(1500);
  await fotografar(pagina, 'agenda.png');
  await painel.irPara('Relatórios');
  await painel.escolher('Período', 'Últimos 30 dias');
  await pagina.waitForSelector('section.cartao h2:text-is("Por dia")');
  await esperar(1200);
  await fotografar(pagina, 'relatorios.png');
  await pagina.evaluate("localStorage.setItem('ssc_tema', 'escuro')");
  await pagina.reload();
  await painel.irPara('Atendimento');
  await esperar(1500);
  await fotografar(pagina, 'painel-escuro.png');
}

/**
 * A mesma TV e a página inicial com o logo, o nome e a paleta Vinho de uma clínica fictícia.
 * @param {Painel} painel @param {string} token @param {Pedir} pedir @param {Pagina} tv
 */
async function capturarIdentidade(painel, token, pedir, tv) {
  const envio = await fetch(`${painel.servidor.base}/api/admin/aparencia/logo`, {
    method: 'POST', headers: { 'Content-Type': 'image/svg+xml', Authorization: `Bearer ${token}` }, body: logoFicticio('#8E1F3F'),
  });
  if (!envio.ok) throw new Error(`Envio do logo respondeu ${envio.status}.`);
  await pedir('PUT', '/api/admin/config', { paleta: 'vinho', nome_clinica: 'Clínica Sol' });
  await tv.reload();
  await tv.waitForSelector('#atual .codigo');
  await esperar(2500);
  await fotografar(tv, 'tv-personalizada.png');
  const inicio = await abrirTelaPublica(painel, '/', PAINEL, '.logo');
  await fotografar(inicio, 'inicio-personalizado.png');
}

/** Prévia para redes sociais (1280×640): o logo do SSC, a frase e o painel. @param {Painel} painel */
async function capturarPreviaSocial(painel) {
  if (!painel.contexto) throw new Error('O navegador não foi iniciado.');
  const pagina = await painel.contexto.newPage();
  await pagina.setViewportSize({ width: 1280, height: 640 });
  const logo = fs.readFileSync(path.join(RAIZ, 'web', 'shared', 'marca', 'ssc-logo-horizontal-negativo.svg')).toString('base64');
  const tela = fs.readFileSync(path.join(SAIDA, 'painel.png')).toString('base64');
  const fonte = fs.readFileSync(path.join(RAIZ, 'web', 'shared', 'fontes', 'poppins-700.woff2')).toString('base64');
  await pagina.setContent(`<style>@font-face{font-family:P;src:url(data:font/woff2;base64,${fonte})}body{margin:0;width:1280px;height:640px;background:#0B2A4A;font-family:P,Arial;color:#fff;overflow:hidden}
    .t{position:absolute;left:72px;top:150px;width:470px}.t img{width:230px}.t h1{font-size:50px;line-height:1.1;margin:44px 0 0;letter-spacing:-1px}
    .t p{font-size:22px;color:#BFD0E2;margin-top:22px;line-height:1.45}.p{position:absolute;left:600px;top:90px;width:820px;border-radius:18px;box-shadow:0 30px 70px rgba(0,0,0,.45)}</style>
    <div class="t"><img src="data:image/svg+xml;base64,${logo}"><h1>Senha chamada, paciente avisado.</h1><p>Totem, TV com voz e painel para clínicas e consultórios.</p></div>
    <img class="p" src="data:image/png;base64,${tela}">`);
  await pagina.evaluate('document.fonts.ready');
  await esperar(300);
  await pagina.screenshot({ path: path.join(SAIDA, 'previa-social.png') });
}

async function principal() {
  fs.mkdirSync(SAIDA, { recursive: true });
  const painel = new PainelNoNavegador(PORTA);
  await painel.iniciar();
  try {
    const token = await painel.servidor.entrarComoAdmin();
    const pedir = criarPedir(painel, token);
    const clinica = await prepararClinica(painel, token, pedir);
    await marcarConsultas(pedir, clinica.profissionais);
    await montarFila(pedir, clinica);
    const tv = await abrirTelaPublica(painel, '/tv/?som=off', { width: 1600, height: 900 }, '#atual .codigo');
    await fotografar(tv, 'tv.png');
    await fotografar(await abrirTelaPublica(painel, '/totem/', { width: 1080, height: 1920 }, '.opcao[data-letra="E"]'), 'totem.png');
    await capturarPainel(painel, clinica.guiche.id);
    await capturarIdentidade(painel, token, pedir, tv);
    await capturarPreviaSocial(painel);
    if (painel.errosDaPagina.length) throw new Error(`Erros nas páginas: ${painel.errosDaPagina.join(' | ')}`);
    process.stdout.write(`Capturas gravadas em ${path.relative(RAIZ, SAIDA)}\n`);
  } finally {
    await painel.parar();
  }
}

await principal();
