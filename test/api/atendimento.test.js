const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

const servidor = new ServidorDeTeste(4111);
let token = '';
/** @type {{ guiche: any, consultorio: any, outroConsultorio: any }} */
let locais;
const pedir = (metodo, caminho, corpo) => servidor.pedir(metodo, caminho, { token, corpo });

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
  await servidor.cadastrarLocaisDeExemplo(token);
  const { corpo } = await pedir('GET', '/api/locais');
  const consultorios = corpo.filter((local) => local.tipo === 'consultorio');
  locais = { guiche: corpo.find((local) => local.tipo === 'guiche'), consultorio: consultorios[0], outroConsultorio: consultorios[1] };
});
after(() => servidor.parar());

test('totem emite N001, informa quantos estão à frente e limita repetição', async () => {
  const primeira = await servidor.pedir('POST', '/api/totem/senha', { corpo: {} });
  assert.equal(primeira.corpo.codigo, 'N001');
  assert.equal(primeira.corpo.a_frente, 0);
  assert.equal((await servidor.pedir('POST', '/api/totem/senha', { corpo: {} })).status, 429);
});

test('guichê chama a preferencial antes e finaliza a anterior ao chamar outra', async () => {
  const preferencial = await pedir('POST', '/api/senhas', { fila: 'recepcao', prioridade: true });
  assert.equal(preferencial.corpo.codigo, 'P001');
  const proxima = () => pedir('POST', '/api/senhas/proxima', { local_id: locais.guiche.id });
  assert.equal((await proxima()).corpo.codigo, 'P001');
  const seguinte = await proxima();
  assert.equal(seguinte.corpo.codigo, 'N001');
  assert.equal(seguinte.corpo.local_nome, locais.guiche.nome);
  const finalizadas = await pedir('GET', '/api/senhas?fila=recepcao&status=finalizada,ausente');
  assert.deepEqual(finalizadas.corpo.map((senha) => senha.codigo), ['P001']);
  assert.equal((await proxima()).status, 404);
});

test('encaminhar ao consultório finaliza a senha de origem', async () => {
  const [origem] = (await pedir('GET', '/api/senhas?status=chamada')).corpo;
  const nova = await pedir('POST', '/api/senhas', { paciente: 'Maria da Silva Souza', consultorio_id: locais.consultorio.id, senha_origem_id: origem.id });
  assert.equal(nova.corpo.codigo, 'C001');
  assert.equal((await pedir('GET', '/api/senhas?status=chamada')).corpo.length, 0);
  assert.equal((await pedir('POST', `/api/senhas/${nova.corpo.id}/chamar`, { local_id: locais.guiche.id })).status, 400);
  assert.equal((await pedir('POST', '/api/senhas/proxima', { local_id: locais.outroConsultorio.id })).status, 404);
  assert.equal((await pedir('POST', '/api/senhas/proxima', { local_id: locais.consultorio.id })).corpo.codigo, 'C001');
});

test('TV mostra o nome conforme a configuração', async () => {
  const pacienteNaTv = async () => (await servidor.pedir('GET', '/api/tv')).corpo.consultorio[0].paciente;
  const configurar = (formato) => pedir('PUT', '/api/admin/config', { tv_nome_formato: formato });
  assert.equal(await pacienteNaTv(), 'Maria S.');
  await configurar('completo');
  assert.equal(await pacienteNaTv(), 'Maria da Silva Souza');
  await configurar('campainha');
  assert.equal(await pacienteNaTv(), null);
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.tv_voz, false);
});

test('rechamar conta as chamadas e senha encerrada não pode ser chamada', async () => {
  const [senha] = (await pedir('GET', '/api/senhas?fila=consultorio')).corpo;
  assert.equal((await pedir('POST', `/api/senhas/${senha.id}/chamar`, {})).corpo.vezes_chamada, 2);
  assert.equal((await pedir('POST', `/api/senhas/${senha.id}/status`, { status: 'inexistente' })).status, 400);
  assert.equal((await pedir('POST', `/api/senhas/${senha.id}/status`, { status: 'finalizada' })).corpo.status, 'finalizada');
  assert.equal((await pedir('POST', `/api/senhas/${senha.id}/chamar`, {})).status, 400);
  assert.equal((await pedir('POST', '/api/senhas/999/status', { status: 'ausente' })).status, 404);
  assert.equal((await pedir('POST', '/api/senhas', { consultorio_id: locais.consultorio.id })).status, 400);
});

test('relatório e encerramento do dia', async () => {
  await pedir('POST', '/api/senhas', { fila: 'recepcao' });
  const { corpo: relatorio } = await pedir('GET', '/api/relatorios');
  assert.ok(relatorio.porStatus.length && relatorio.espera.length && relatorio.porUsuario.length && relatorio.porHora.length);
  assert.equal((await pedir('GET', '/api/admin/pendentes')).corpo.total, 1);
  assert.equal((await pedir('POST', '/api/admin/encerrar-dia')).corpo.encerradas, 1);
  assert.equal((await pedir('GET', '/api/admin/pendentes')).corpo.total, 0);
});

test('relatório por período: tabelas por dia e por tipo, CSV para o Excel e período inválido recusado', async () => {
  const hoje = (await pedir('GET', '/api/relatorios')).corpo.de;
  const { corpo: periodo } = await pedir('GET', `/api/relatorios?de=2026-01-01&ate=${hoje}`);
  assert.equal(periodo.de, '2026-01-01');
  assert.ok(periodo.porDia.length && periodo.porTipo.length);
  const autorizacao = { headers: { Authorization: `Bearer ${token}` } };
  const planilha = await fetch(`${servidor.base}/api/relatorios.xlsx?de=${hoje}&ate=${hoje}`, autorizacao);
  assert.equal(planilha.status, 200);
  assert.match(planilha.headers.get('content-disposition') ?? '', /ssc-relatorio-.*\.xlsx/);
  assert.equal(Buffer.from(await planilha.arrayBuffer()).subarray(0, 2).toString(), 'PK', 'o .xlsx é um ZIP');
  const dados = await fetch(`${servidor.base}/api/relatorios/senhas.csv?de=${hoje}&ate=${hoje}`, autorizacao);
  assert.match((await dados.text()).split('\r\n')[0], /^\uFEFF?data,codigo,fila,tipo,/);
  assert.equal((await pedir('GET', '/api/relatorios?de=2026-12-10&ate=2026-12-01')).status, 400);
  assert.equal((await pedir('GET', '/api/relatorios?de=2020-01-01&ate=2026-12-01')).status, 400);
});

test('metas dos relatórios: gerente define, vêm com o relatório; valor fora do limite é recusado; atendente não muda', async () => {
  const salvas = await pedir('PUT', '/api/relatorios/metas', { espera_recepcao: 20, fila: '', faltas: '15' });
  assert.equal(salvas.status, 200, JSON.stringify(salvas.corpo));
  assert.deepEqual(salvas.corpo, { espera_recepcao: 20, espera_consultorio: null, fila: null, faltas: 15 });
  assert.deepEqual((await pedir('GET', '/api/relatorios')).corpo.metas, salvas.corpo);
  for (const ruim of [{ espera_recepcao: 0 }, { faltas: 101 }, { fila: 'muitos' }, { espera_consultorio: 2.5 }]) {
    assert.equal((await pedir('PUT', '/api/relatorios/metas', ruim)).status, 400, JSON.stringify(ruim));
  }
  const atendente = await servidor.criarUsuarioPronto(token, { nome: 'Rosa', usuario: 'rosa', perfil: 'atendente' });
  assert.equal((await servidor.pedir('PUT', '/api/relatorios/metas', { token: atendente, corpo: { fila: 3 } })).status, 403);
});
