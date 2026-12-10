# Especificação: próximas implementações do SSC

Dezembro de 2026. Itens escolhidos pelo titular:

| Nº | Item | Proposta de versão |
|---|---|---|
| 1 | Tela "Sobre o SSC" no painel | 2.19.0 |
| 2 | Tela "Suporte" no painel, com pacote de diagnóstico | **adiado**: espera o e-mail da empresa |
| 3 | Aceite dos Termos no instalador do Linux | 2.19.0 |
| 7 | Várias TVs, cada uma com os seus locais | 2.20.0 |
| 5 | Avisos e imagens na TV | 2.20.0 |
| 8 | QR code na senha para acompanhar a fila pelo celular | 2.21.0 |
| 9 | Agenda: dias sem atendimento, bloqueios, consultas recorrentes e lista de espera | 2.22.0 |

O 7 vem antes do 5 porque os avisos são escolhidos por TV. Cada versão segue o fluxo de sempre: testes primeiro, `npm run verificar`, instalador de teste em Downloads, aprovação do titular e só então a publicação.

**Regras que valem para todos os itens**

- Nenhuma trava de licença no aplicativo. A proteção comercial fica nos documentos (decisão do titular).
- Nada de dados de pacientes em registros técnicos, na auditoria, no pacote de diagnóstico ou nas telas públicas além do que a TV já mostra.
- Tudo funciona sem internet, na rede local da clínica.
- Cada tela nova funciona no claro e no escuro e em telas pequenas, e tem teste no navegador.
- Toda ação administrativa nova entra na auditoria, com rótulo no painel.

---

## Item 1. Tela "Sobre o SSC"

**Objetivo:** mostrar quem é o titular, a versão e as regras de uso, para qualquer pessoa da clínica.

**Onde fica:** no menu do usuário (junto de "Trocar senha" e "Sair"), item **Sobre o SSC**. Abre uma janela, sem trocar de tela. Qualquer perfil de usuário vê.

**Conteúdo da janela:**
- logo do SSC (no escuro, a versão negativa);
- "SSC — Sistema de Senhas de Consultórios/Clínicas", versão instalada (ex.: 2.19.0) e sistema do servidor (Windows ou Linux);
- "© 2026 Euzébio Pereira da Silva Filho. Todos os direitos reservados.";
- "Licença de uso perpétua, por unidade. Manutenção e suporte em contrato à parte.";
- links que abrem numa aba nova:
  - **Termos de Licença de Uso**: `/sobre/termos`;
  - **Privacidade (LGPD)**: `/sobre/privacidade`;
  - **Componentes de terceiros**: `/sobre/terceiros`.

**Servidor:**
- `GET /sobre/termos`, `/sobre/privacidade` e `/sobre/terceiros` devolvem uma página simples, com o texto de `TERMOS-DE-LICENCA.md`, `docs/PRIVACIDADE-LGPD.md` e `THIRD-PARTY-NOTICES.txt` convertido para HTML (títulos, listas e negrito), com as cores da clínica.
- Os três são públicos: não têm segredo e a clínica deve poder consultá-los sem login.
- Fora dos pacotes, quando o `THIRD-PARTY-NOTICES.txt` não existe (por exemplo, em desenvolvimento), a página diz que a lista acompanha os instaladores.
- `GET /api/config` passa a trazer `versao`, se ainda não trouxer.

**Testes:**
- API: as três páginas respondem 200 com o título certo, sem login.
- Navegador: abrir "Sobre o SSC" pelo menu, conferir a versão e o link dos Termos.

---

## Item 2. Tela "Suporte" (adiado)

> **Adiado pelo titular** até ele ter o e-mail da empresa. A especificação abaixo fica guardada para quando for retomada.

**Objetivo:** a clínica acha os seus canais de atendimento sem procurar papel, e manda a você as informações técnicas de que precisa, sem dados de pacientes.

**Onde fica:** item **Suporte** no menu lateral, no grupo do sistema, para todos os perfis. O pacote de diagnóstico é só para o administrador.

**Conteúdo da tela:**

1. **Fale com o suporte:** e-mail, WhatsApp (só mensagens) e telefone (só ligações), com o horário de atendimento. Cada canal vira um link: `mailto:`, `https://wa.me/<número>` e `tel:`. Inclui o aviso: "Problema crítico (não dá para chamar senhas)? Ligue."
2. **Dados para informar no atendimento:** um quadro com a versão, o sistema do servidor, o endereço do painel (IP e porta) e o nome da clínica, com o botão **Copiar** (para colar no WhatsApp).
3. **Pacote de diagnóstico** (só administrador): botão **Gerar pacote de diagnóstico**. Antes de baixar, uma janela mostra o que vai no arquivo e o que nunca vai. O arquivo baixado é `ssc-diagnostico-AAAA-MM-DD-HHMM.json`, legível em qualquer editor, para a clínica conferir antes de enviar.

**De onde vêm os contatos:**
- São seus e iguais para todas as clínicas. Ficam num arquivo local, fora do Git (`comercial/contatos-do-suporte.json`, no `.gitignore`), e o `npm run empacotar` os coloca dentro do pacote.
- Sem o arquivo, a tela mostra só o GitHub (@Ep3rii) e avisa que os contatos não foram configurados.
- O administrador da clínica não edita os contatos.

**O que entra no pacote de diagnóstico:**

| Grupo | Conteúdo |
|---|---|
| Sistema | versão do SSC e do Node, sistema operacional, arquitetura, memória livre e total, espaço livre no disco dos dados, tempo ligado |
| Rede | IPs do servidor, portas HTTP e HTTPS, HTTPS ligado, IP fixado ou automático, último aviso de mudança de IP |
| Backups | pasta, dias mantidos, data, tipo e tamanho de cada backup |
| Uso (só contagens) | senhas emitidas hoje e nos últimos 7 dias, locais, tipos de senha, profissionais, usuários ativos por perfil, consultas futuras |
| Configurações | as configurações, exceto as de texto livre (nome por tela e mensagem do totem) |
| Auditoria | resultado da verificação de integridade e contagem de ações por categoria nos últimos 7 dias |
| Registros técnicos | os últimos 300 eventos do servidor, com os erros em destaque |

**O que nunca entra:** nomes, telefones, documentos e observações de pacientes; nomes de usuários; senhas e hashes; tokens de sessão; chaves de certificados; o banco de dados; os logos.

**Registros técnicos:** o `LoggerJson` ganha uma memória dos últimos 300 eventos, injetada pela composição. Isso funciona igual no Windows e no Linux, sem ler arquivos de log. Os eventos já seguem a regra de não ter dados de pacientes.

**Servidor:**
- `GET /api/suporte` (qualquer usuário logado) devolve os contatos e os dados do quadro 2.
- `GET /api/admin/suporte/diagnostico` (administrador) devolve o JSON para baixar.
- Auditoria: `diagnostico_gerado`.

**Testes:**
- Unidade: o montador do pacote nunca inclui chaves proibidas, com uma lista de nomes de campos conferida em teste.
- API: o pacote não contém o nome de um paciente cadastrado no teste; um gerente recebe 403.
- Navegador: copiar os dados e baixar o pacote.

---

## Item 3. Aceite dos Termos no instalador do Linux

**Objetivo:** dar ao Linux a mesma prova de aceite que o Windows já tem.

**Comportamento no `install.sh` (e no `.run`, que o chama):**
1. Depois de ter os arquivos do SSC (pacote local ou baixado) e antes de instalar, o terminal mostra:
   - o título e a versão dos Termos;
   - o caminho do arquivo;
   - a pergunta "Ler os Termos agora? [s/N]", que, se respondida com sim, abre o texto com `more`;
   - a pergunta "Você aceita os Termos de Licença de Uso do SSC? [s/N]".
2. Sem "s", a instalação para: "Instalação cancelada: é preciso aceitar os Termos." Nada é alterado no sistema.
3. O aceite fica registrado em `/var/lib/ssc/termos-aceitos.txt`, com a versão dos Termos, a data e hora e o usuário que rodou o `sudo` (`SUDO_USER`).
4. **Numa atualização**, pergunta de novo só se a versão dos Termos mudou desde o último aceite.
5. **Sem perguntas** (`SSC_SEM_PERGUNTAS=1`): exige `SSC_ACEITAR_TERMOS=1`. Sem ela, para com uma mensagem que explica a variável. O registro diz "aceito por variável".

**A versão dos Termos** é lida da linha "Versão dos termos: X" do próprio `TERMOS-DE-LICENCA.md`. Se a linha mudar de formato, o teste avisa.

**Também:**
- README: atualizar os exemplos sem perguntas com `SSC_ACEITAR_TERMOS=1`.
- O resumo final do instalador já mostra onde estão os Termos; acrescentar a versão aceita.
- ShellCheck aprova, e as funções novas seguem o padrão `principal` do script.

**Testes:**
- Unidade: a leitura da versão dos Termos.
- Instalação em contêiner Linux, no estilo dos testes do empacotamento: (a) sem a variável e sem terminal, a instalação falha sem alterar nada; (b) com a variável, instala e grava o registro.

**Windows (decidido):** o instalador também registra o aceite em `C:\SSC\dados\termos-aceitos.txt`, no mesmo formato, com o usuário do Windows que instalou. A página de aceite do NSIS continua aparecendo em toda instalação e atualização.

---

## Item 7. Várias TVs, cada uma com os seus locais

**Objetivo:** cada TV mostra e anuncia só as chamadas que interessam ao lugar onde está (por exemplo, a recepção do térreo e os consultórios do 2º andar).

**Cadastro:** nova tela **Cadastros › TVs**, para gerente e administrador, no mesmo padrão dos guichês e consultórios. Cada TV tem:

| Campo | Regra |
|---|---|
| Nome | até 40 caracteres, único (ex.: "TV da recepção") |
| Endereço | gerado do nome e único (ex.: `recepcao`). A TV abre em `http://IP:PORTA/tv/?tela=recepcao` |
| Locais | "Todos os locais" ou uma lista de guichês e consultórios |
| Som | "Igual às configurações" (padrão), "Só campainha" ou "Sem som" |
| Mostrar avisos | sim ou não (item 5) |
| Ativa | sim ou não |

Na lista, cada TV mostra o endereço com **Copiar** e um QR code do endereço, que ajuda a configurar uma smart TV pela câmera do celular. Limite de 20 TVs.

**Comportamento da TV:**
- **`/tv/` sem `?tela=`:** funciona como hoje (todas as chamadas). O `?fila=recepcao|consultorio` continua valendo, por compatibilidade.
- **`/tv/?tela=<endereço>`:** busca a sua configuração e mostra no histórico só as chamadas dos seus locais. Toca e anuncia só essas.
- **TV desativada ou excluída:** a tela mostra todas as chamadas e um aviso discreto no rodapé, "TV não encontrada nos cadastros". Nunca fica em branco.
- **Cadastro alterado:** a TV aberta aplica a mudança na hora, pelo evento `config`.

**Servidor:**
- Tabela nova `tvs` (id, nome, endereco, locais em JSON ou `null` para todos, som, mostrar_avisos, ativa).
- `GET /api/tv?tela=<endereço>` filtra as últimas chamadas pelos locais, já no banco, para o histórico continuar cheio.
- O evento `chamada` passa a levar `local_id`, e a TV filtra quando recebe. O payload continua só com o que a sala de espera pode ver.
- Rotas `GET/POST/PUT /api/tvs` (gerente). Auditoria: `tv_criada` e `tv_alterada`.

**Testes:**
- API: o filtro por locais e o endereço único.
- Navegador: duas TVs abertas, uma da recepção e uma dos consultórios. Uma chamada no Guichê 1 aparece só na primeira, e uma TV com "Sem som" não anuncia.

---

## Item 5. Avisos e imagens na TV

**Objetivo:** a TV mostra campanhas, horários e recados nos intervalos entre as chamadas, sem nunca atrapalhar uma chamada.

**Cadastro:** nova tela **TV › Avisos**, para gerente e administrador. Cada aviso é:
- **de texto:** título (até 60 caracteres) e mensagem (até 200); ou
- **de imagem:** PNG, JPEG ou WebP de até 2 MB, conferido pelo conteúdo, como os logos. Tamanho recomendado: 1920×1080, deitada.

Campos comuns:

| Campo | Regra |
|---|---|
| Ativo | sim ou não |
| Duração | de 5 a 60 segundos (padrão 10) |
| Período | data de início e de fim, opcionais. Fora do período, o aviso não aparece |
| TVs | todas, ou as escolhidas (item 7) |
| Ordem | arrastar ou setas |

A lista tem uma prévia de cada aviso, como ele fica na TV. Ao cadastrar, aparece um lembrete: "Não coloque dados de pacientes nos avisos." Limites: 30 avisos e 50 MB de imagens.

**Exibição na TV:**
- Os avisos ocupam a **área principal**, onde fica a senha chamada. O histórico de "Últimas chamadas" continua sempre visível ao lado.
- Os avisos só aparecem quando não houve chamada nos últimos **20 segundos**. Então eles se revezam, cada um pela sua duração, com uma transição suave (que respeita "reduzir movimento").
- **Uma chamada interrompe o aviso na hora**, com campainha, voz e destaque, como hoje. Passados 20 segundos sem chamada, os avisos voltam.
- TV com "Mostrar avisos: não", ou sem avisos válidos naquele dia: funciona exatamente como hoje.
- O texto dos avisos usa as cores da clínica e funciona no claro e no escuro.

**Servidor:**
- Tabela nova `avisos_da_tv`. As imagens ficam na pasta de dados, em `midia-da-tv/`, com o hash do conteúdo no nome, como no acervo de logos.
- `GET /api/tv/avisos?tela=<endereço>` (público) devolve só os avisos ativos, no período e daquela TV.
- `GET /midia-da-tv/<arquivo>` serve as imagens, com nome conferido e cache longo.
- Rotas de cadastro para gerente. Envio de imagem no mesmo esquema do logo. Evento `avisos` para as TVs recarregarem.
- Auditoria: `aviso_criado`, `aviso_alterado` e `aviso_excluido`.

**Fora do escopo:** vídeos (tamanho, formatos e desempenho em smart TVs), que ficam para depois.

**Observação:** as imagens dos avisos, como os logos, não entram no backup do banco. Documentar isso na tela de backups.

**Testes:**
- Unidade: a regra "aviso vale hoje nesta TV" e o revezamento com interrupção. O relógio é injetado.
- API: recusa um arquivo que não é imagem e o limite de tamanho.
- Navegador: o aviso aparece depois do intervalo, some com uma chamada e volta depois.

---

## Item 8. QR code na senha para acompanhar a fila pelo celular

**Objetivo:** o paciente pode sair de perto da TV e acompanhar pelo celular quantas pessoas estão na frente e quando é chamado.

**Limitação importante, que deve ficar explícita na tela de configuração:** o celular precisa alcançar o servidor do SSC. Isso funciona no Wi-Fi da clínica, se ele for a mesma rede do servidor. Muitas redes de visitantes isolam os aparelhos, e aí o QR não funciona. Por isso a opção vem **desligada**.

**Configuração** (Configurações › Totem):
- **Mostrar QR code para acompanhar pelo celular:** desligado por padrão.
- **Endereço para o celular:** já preenchido com o IP atual do servidor e a porta HTTP (ex.: `http://192.168.0.10:3000`), editável. O painel testa o endereço e avisa se ele não responde.
- **Nome do Wi-Fi para o paciente** (opcional), impresso junto do QR ("Conecte-se ao Wi-Fi Clínica Sol").

**Na senha:**
- **Impressa:** um QR de cerca de 25 mm, em preto, abaixo do código, com a frase "Acompanhe pelo celular" e o nome do Wi-Fi, se houver.
- **Na tela do totem:** depois de emitir, o QR aparece por 15 segundos ao lado da confirmação, para quem não imprime ou prefere fotografar.
- **O QR aponta para** `<endereço>/fila/?s=<token>`. O token é aleatório (16 bytes, base64url), guardado na senha (coluna nova `token_publico`). Não dá para adivinhar o de outra pessoa.

**Página `/fila` (pública e leve, feita para celular):**

| Situação da senha | O que a página mostra |
|---|---|
| Aguardando | o código, "X pessoas na sua frente" e o tempo médio de espera de hoje |
| Chamada | em destaque: "Sua vez! Dirija-se ao Guichê 2". Vibra (no Android) e muda o título da aba |
| Encaminhada ao consultório | segue a senha nova (pela senha de origem): "Aguarde ser chamado no Consultório 1" e o código novo |
| Em atendimento ou finalizada | "Atendimento em andamento" ou "Atendimento concluído. Obrigado!" |
| Ausente | "Sua senha foi chamada e você não compareceu. Procure a recepção." |
| Outro dia ou token inválido | "Esta senha não é mais válida." |

A página mostra o logo, o nome e as cores da clínica (tela `inicio`) e funciona no claro e no escuro. Ela se atualiza pelo tempo real (Socket.IO), com uma consulta a cada 20 segundos como reserva. **Nunca mostra nome de paciente.**

**Servidor:**
- `GET /api/fila/:token` devolve código, situação, quantos estão à frente, local e espera média. Tem limite de consultas por IP.
- O QR é gerado no próprio totem por uma biblioteca pequena de código aberto (ex.: `qrcode-generator`, licença MIT), que entra nos componentes de terceiros. Sem internet.

**Testes:**
- Unidade: as situações da página e o acompanhamento da senha encaminhada.
- API: um token inválido devolve 404, e a resposta nunca tem o nome do paciente.
- Navegador: emitir pelo totem, abrir `/fila` e ver a página mudar quando a senha é chamada.

---

## Item 9. Agenda mais completa

Quatro partes, que podem ser entregues juntas ou em duas versões (9a e 9b, depois 9c e 9d).

### 9a. Dias sem atendimento (feriados e recessos)

**Cadastro:** Agenda › botão **Dias sem atendimento** (gerente e administrador). Fica na Agenda, e não em Configurações, porque Configurações é só do administrador. Cada dia tem:
- data e descrição (ex.: "Natal");
- opção **todo ano**, para datas fixas.

Na janela, um calendário marca **vários dias de uma vez** (Shift+clique marca um período, como um recesso), com a mesma descrição. Os dias cadastrados ficam numa lista agrupada ("todo ano" e cada ano), com caixas de seleção para **remover um ou vários** de uma vez (e "selecionar os que já passaram").

O botão **Adicionar feriados nacionais de data fixa** sugere só os que não mudam de data (entram como "todo ano"). Carnaval, Sexta-feira Santa, Corpus Christi e os feriados estaduais e municipais (por exemplo, os de São Luís) a clínica marca no calendário. A clínica revisa a lista antes de salvar.

**Efeito:**
- No calendário da agenda, o dia aparece marcado, com a descrição.
- A grade de horários desse dia fica sem horários.
- O servidor recusa uma consulta nesse dia, com uma mensagem clara.
- Ao cadastrar um dia que já tem consultas, o painel avisa e lista essas consultas (data, hora e profissional) para remarcar. Nada é cancelado sozinho.

### 9b. Bloqueios de horário por profissional

**Cadastro:** na agenda, botão **Bloquear horário** (todos os perfis que usam a agenda). Cada bloqueio tem:
- o profissional;
- a data, ou um período de datas;
- o dia inteiro, ou um intervalo de horas;
- o motivo (ex.: férias, congresso, cirurgia).

**Efeito:**
- Os horários bloqueados aparecem riscados na grade, com o motivo.
- O servidor recusa consultas nesses horários.
- Conflitos com consultas já marcadas são avisados e listados, como no 9a.
- Auditoria: `bloqueio_criado` e `bloqueio_removido`.

### 9c. Consultas recorrentes

**Na janela de marcar consulta:**
- campo **Repetir**: não repete (padrão), toda semana, a cada 2 semanas ou todo mês (no mesmo dia do mês);
- campo **Quantas vezes**, de 2 a 52.

**Fluxo em duas etapas:**
1. O painel pede uma prévia (`POST /api/agendamentos/serie/previa`) e mostra a lista de datas, com a situação de cada uma: livre, ocupada, dia sem atendimento ou bloqueada.
2. A pessoa confirma **Marcar as livres** ou volta para ajustar.

Cada consulta da série é uma consulta comum (check-in, falta e cancelamento funcionam igual) e leva um `serie_id` (coluna nova).

- **Alterar ou cancelar uma consulta da série:** pergunta "Só esta" ou "Esta e as próximas".
- Auditoria: um registro para a série, com o número de consultas criadas.

### 9d. Lista de espera

**Cadastro:** painel **Lista de espera** na tela da agenda, com um contador. Cada pedido tem:
- paciente e telefone;
- profissional, ou "qualquer um";
- preferência: manhã, tarde ou qualquer período, e dias da semana;
- observação.

Cada pedido tem uma situação: aguardando, encaixado ou desistiu.

**Quando um horário vaga** (consulta futura cancelada ou desmarcada), o painel avisa: "Horário liberado: 2 pessoas na lista de espera para Dra. Ana". O aviso tem o botão **Ver**, que destaca quem combina com o horário.

**Encaixar** abre a janela de marcar consulta já com o paciente, o telefone e o horário vago. Ao salvar, o pedido fica como encaixado.

**LGPD:**
- A lista guarda nome e telefone, então entra na anonimização automática pelo prazo de retenção configurado.
- Pedidos encerrados (encaixado ou desistiu) são anonimizados depois desse prazo, contado do encerramento.
- A auditoria registra os pedidos sem o nome do paciente.

### Testes do item 9

- Unidade: o cálculo dos feriados móveis (Páscoa de vários anos conferida), a geração das datas da série e a verificação de conflitos.
- API: recusa de consulta em dia sem atendimento e em horário bloqueado; prévia e criação da série; anonimização da lista de espera.
- Navegador: marcar uma série semanal com uma data em feriado, e encaixar alguém da lista de espera depois de cancelar uma consulta.

### Fora do escopo do item 9

**Horário de atendimento de cada profissional** (por exemplo, "Dra. Ana só às terças e quintas, das 8h às 12h"): feito na 2.23, junto com o backup para pen drive ou rede (ideia 10) e os ajustes da voz da TV (ideia 11).

---

## Decisões do titular (10/12/2026)

1. **Item 2 (Suporte) adiado** até o titular ter o e-mail da empresa.
2. **QR code desligado por padrão.**
3. **O Windows também registra o aceite dos Termos** num arquivo, como o Linux.
4. **Gerente e administrador** cadastram TVs e avisos.
5. **Sem MSIX:** o instalador do Windows continua em NSIS. A assinatura digital fica para quando houver um certificado.
6. **Ordem das versões:** 2.19 (itens 1 e 3), 2.20 (7 e 5), 2.21 (8) e 2.22 (9).
