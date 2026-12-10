const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4427);

/** A próxima data (depois de hoje) no dia da semana pedido (0 = domingo). @param {number} diaDaSemana */
const proximo = (diaDaSemana) => painel.pagina.evaluate((dia) => {
  const data = new Date();
  data.setHours(12, 0, 0, 0);
  do data.setDate(data.getDate() + 1); while (data.getDay() !== dia);
  return data.toLocaleDateString('sv-SE');
}, diaDaSemana);

/** @param {string} iso */
const escolherData = (iso) => painel.pagina.evaluate((data) => {
  const campo = /** @type {HTMLInputElement} */ (document.querySelector('#ag-data'));
  campo.value = data;
  campo.dispatchEvent(new Event('change', { bubbles: true }));
}, iso);

before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
});
after(() => painel.parar());

test('horário próprio pela tela: a agenda oferece só os horários dele e avisa no dia em que não atende', async () => {
  const { pagina } = painel;
  await painel.irPara('Profissionais');
  await pagina.click('[data-acao="editarProfissional"]');
  await pagina.fill('#modal [name=nome]', 'Dra. Ana');
  await pagina.check('#modal [name=tipo_horario][value=proprio]');
  await pagina.check('#modal [name=dia_2]');
  await pagina.fill('#modal [name=ini_2_0]', '08:00');
  await pagina.fill('#modal [name=fim_2_0]', '10:00');
  await pagina.click('#modal-ok');
  await pagina.waitForSelector('.tabela td[data-rotulo="Atende"]:text-is("ter")');
  const [ana] = (await painel.servidor.pedir('GET', '/api/profissionais', { token: await painel.servidor.entrarComoAdmin() })).corpo;
  assert.deepEqual(ana.horario, { 2: [['08:00', '10:00']] });
  await painel.irPara('Agenda');
  await pagina.click('[data-acao="novoAgendamento"]');
  await escolherData(await proximo(2));
  await pagina.waitForSelector('#ag-horarios .horario');
  assert.deepEqual(await pagina.locator('#ag-horarios .horario').allTextContents(), ['08:00', '08:30', '09:00', '09:30']);
  await escolherData(await proximo(1));
  await pagina.waitForSelector('#ag-horarios .sem-horario:has-text("Dra. Ana não atende neste dia da semana")');
  await pagina.click('#modal [data-acao="fecharModal"]');
  assert.deepEqual(painel.errosDaPagina, []);
});
