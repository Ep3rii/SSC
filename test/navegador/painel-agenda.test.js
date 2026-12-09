const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4211);
before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
});
after(() => painel.parar());

test('cadastrar profissional pela tela', async () => {
  const { pagina } = painel;
  await painel.irPara('Profissionais');
  await pagina.click('[data-acao="editarProfissional"]');
  await pagina.fill('#modal [name=nome]', 'Dra. Ana Souza');
  await painel.escolher('Consultório onde atende', 'Consultório 1');
  await pagina.click('#modal-ok');
  await pagina.waitForSelector('.tabela td:has-text("Dra. Ana Souza")');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('marcar consulta amanhã escolhendo data e horário', async () => {
  const { pagina } = painel;
  await painel.irPara('Agenda');
  await pagina.click('[data-acao="novoAgendamento"]');
  await pagina.fill('#modal [name=paciente]', 'Carlos Pereira');
  await pagina.click('#modal .data-botao');
  await pagina.click('.data-painel [data-ir="amanha"]');
  await pagina.locator('#ag-horarios .horario:not(:disabled)').first().click();
  await pagina.click('#modal-ok');
  await painel.esperarAviso('Agendado');
  await pagina.waitForSelector('.dia-agenda td:has-text("Carlos Pereira")');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('o calendário navega por mês, pelo seletor de mês e volta para hoje', async () => {
  const { pagina } = painel;
  const titulo = () => pagina.locator('.cal-grade').getAttribute('aria-label');
  const inicial = await titulo();
  await pagina.click('[data-acao="mesAgenda"][data-delta="1"]');
  await pagina.waitForFunction((anterior) => document.querySelector('.cal-grade').getAttribute('aria-label') !== anterior, inicial);
  await pagina.locator('.cal-escolha .seletor-botao-campo').first().click();
  await pagina.locator('.seletor-painel .seletor-opcao', { hasText: 'Março' }).click();
  await pagina.waitForFunction(() => document.querySelector('.cal-grade').getAttribute('aria-label').startsWith('março'));
  await pagina.click('.cal-hoje');
  await pagina.waitForFunction((esperado) => document.querySelector('.cal-grade').getAttribute('aria-label') === esperado, inicial);
  assert.equal(await titulo(), inicial);
});

test('check-in de consulta de hoje gera a senha do consultório', async () => {
  const { pagina, servidor } = painel;
  const token = await servidor.entrarComoAdmin();
  const [profissional] = (await servidor.pedir('GET', '/api/profissionais', { token })).corpo;
  const hoje = await pagina.evaluate(() => new Date().toLocaleDateString('sv-SE'));
  await servidor.pedir('POST', '/api/agendamentos', { token, corpo: { paciente: 'Rita Alves', profissional_id: profissional.id, data: hoje, hora: '23:59' } });
  await painel.abrir('agenda');
  await pagina.click('[data-acao="checkin"]');
  await pagina.click('#modal-ok');
  await painel.esperarAviso('Senha C001 gerada para Rita Alves');
  assert.deepEqual(painel.errosDaPagina, []);
});
