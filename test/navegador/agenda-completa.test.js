const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4403);
let token = '';
/** @type {{ id: number, nome: string }} */
let profissional;

/** @param {string} iso @param {number} dias @returns {string} */
const somarDias = (iso, dias) => new Date(Date.parse(`${iso}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
/** @returns {Promise<string>} a data de hoje no navegador */
const hojeNoNavegador = () => painel.pagina.evaluate(() => new Date().toLocaleDateString('sv-SE'));
/** O campo de data vira um botão com calendário; o valor continua no campo original. @param {string} iso */
const escolherDataNaJanela = (iso) => painel.pagina.evaluate((data) => {
  const campo = /** @type {HTMLInputElement} */ (document.querySelector('#ag-data'));
  campo.value = data;
  campo.dispatchEvent(new Event('change', { bubbles: true }));
}, iso);

before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
  token = await painel.servidor.entrarComoAdmin();
  profissional = (await painel.servidor.pedir('POST', '/api/profissionais', { token, corpo: { nome: 'Dra. Ana' } })).corpo;
});
after(() => painel.parar());

test('feriados nacionais: a sugestão do ano entra com um clique, e o calendário marca o dia', async () => {
  const { pagina } = painel;
  await painel.irPara('Agenda');
  await pagina.click('[data-acao="diasSemAtendimento"]');
  await pagina.click('#modal [data-dias="sugerirFeriados"]');
  await pagina.waitForSelector('#modal .lista-de-feriados input[type=checkbox]');
  assert.equal(await pagina.locator('#modal .lista-de-feriados input[type=checkbox]').count(), 13);
  await pagina.click('#modal [data-dias="salvarFeriados"]');
  await pagina.waitForSelector('#modal .lista-de-dias li:has-text("Natal")');
  await pagina.click('#modal-ok');
  const natal = `${(await hojeNoNavegador()).slice(0, 4)}-12-25`;
  assert.equal((await painel.servidor.pedir('GET', `/api/dias-sem-atendimento/periodo?de=${natal}&ate=${natal}`, { token })).corpo[0].descricao, 'Natal');
  // os próximos testes usam datas relativas a hoje: sem feriados no caminho
  for (const { id } of (await painel.servidor.pedir('GET', '/api/dias-sem-atendimento', { token })).corpo) {
    await painel.servidor.pedir('DELETE', `/api/dias-sem-atendimento/${id}`, { token });
  }
  assert.deepEqual(painel.errosDaPagina, []);
});

test('marcar uma série semanal com uma data em dia sem atendimento: a prévia mostra e só as livres são marcadas', async () => {
  const { pagina, servidor } = painel;
  const primeira = somarDias(await hojeNoNavegador(), 7);
  await servidor.pedir('POST', '/api/dias-sem-atendimento', { token, corpo: { data: somarDias(primeira, 7), descricao: 'Recesso da clínica' } });
  await painel.irPara('Agenda');
  await pagina.click('[data-acao="novoAgendamento"]');
  await pagina.fill('#modal [name=paciente]', 'Marta Semanal');
  await escolherDataNaJanela(primeira);
  await pagina.locator('#ag-horarios .horario:not(:disabled)', { hasText: '09:00' }).click();
  await painel.escolher('Repetir', 'Toda semana');
  await pagina.fill('#modal [name=vezes]', '3');
  await pagina.click('#modal-ok');
  await pagina.waitForSelector('#modal .previa-da-serie li');
  assert.deepEqual(await pagina.locator('#modal .previa-da-serie li').evaluateAll((itens) => itens.map((item) => item.dataset.situacao)), [
    'livre', 'sem_atendimento', 'livre',
  ]);
  assert.match(await pagina.textContent('#modal .previa-da-serie') ?? '', /Recesso da clínica/);
  assert.equal(await pagina.textContent('#modal-ok'), 'Marcar as livres (2)');
  await pagina.click('#modal-ok');
  await painel.esperarAviso('2 consultas marcadas');
  await pagina.waitForSelector('.dia-agenda td:has-text("Marta Semanal")');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('bloquear horário: a grade mostra o horário riscado, com o motivo', async () => {
  const { pagina } = painel;
  const dia = somarDias(await hojeNoNavegador(), 3);
  await painel.irPara('Agenda');
  await pagina.click('[data-acao="bloquearHorario"]');
  await pagina.evaluate((data) => {
    const campo = /** @type {HTMLInputElement} */ (document.querySelector('#modal [name=data_inicio]'));
    campo.value = data;
    campo.dispatchEvent(new Event('change', { bubbles: true }));
  }, dia);
  await pagina.uncheck('#modal [name=dia_inteiro]');
  await pagina.fill('#modal [name=hora_inicio]', '08:00');
  await pagina.fill('#modal [name=hora_fim]', '10:00');
  await pagina.fill('#modal [name=motivo]', 'Cirurgia');
  await pagina.click('#modal-ok');
  await painel.esperarAviso('Horário bloqueado');
  await pagina.click('[data-acao="novoAgendamento"]');
  await escolherDataNaJanela(dia);
  const riscado = pagina.locator('#ag-horarios .horario.bloqueado', { hasText: '08:30' });
  await riscado.waitFor();
  assert.equal(await riscado.isDisabled(), true);
  assert.match(await riscado.getAttribute('title') ?? '', /Cirurgia/);
  await pagina.click('#modal [data-acao="fecharModal"]');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('desmarcar uma consulta avisa quem está na lista de espera, e "Encaixar" marca a pessoa no horário vago', async () => {
  const { pagina, servidor } = painel;
  const amanha = somarDias(await hojeNoNavegador(), 1);
  await servidor.pedir('POST', '/api/lista-de-espera', { token, corpo: { paciente: 'Paula Espera', telefone: '98 96666-3333', periodo: 'qualquer' } });
  await servidor.pedir('POST', '/api/agendamentos', { token, corpo: { paciente: 'Vai Desmarcar', profissional_id: profissional.id, data: amanha, hora: '10:00' } });
  await painel.irPara('Agenda');
  await pagina.waitForSelector('.lista-de-espera li:has-text("Paula Espera")');
  await pagina.click(`[data-acao="diaCalendario"][data-data="${amanha}"]`);
  await pagina.click('[data-acao="statusAgendamento"][data-status="cancelado"]');
  await painel.esperarAviso('Horário liberado: 1 pessoa na lista de espera para Dra. Ana');
  await pagina.click('.aviso .aviso-acao');
  await pagina.waitForSelector('.lista-de-espera li.combina:has-text("Paula Espera")');
  await pagina.click('.lista-de-espera li.combina [data-acao="encaixarEspera"]');
  assert.equal(await pagina.inputValue('#modal [name=paciente]'), 'Paula Espera');
  assert.equal(await pagina.inputValue('#ag-hora'), '10:00');
  await pagina.click('#modal-ok');
  await painel.esperarAviso('Agendado');
  await pagina.waitForSelector('.dia-agenda td:has-text("Paula Espera")');
  await pagina.waitForFunction(() => !document.querySelector('.lista-de-espera li.aguardando'));
  assert.deepEqual(painel.errosDaPagina, []);
});
