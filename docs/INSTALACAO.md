# Guia de instalação na clínica

Para quem instala o SSC na clínica. Segue a ordem de uma visita: o que levar, o servidor, os cadastros, a TV, o totem, os outros computadores, os backups e a conferência final. Os detalhes de cada opção estão no [README](../README.md); a segurança e a restauração, em [SEGURANCA.md](SEGURANCA.md).

## 1. Antes de ir

- [ ] O instalador da versão mais recente, da edição combinada com a clínica, num pen drive. Os instaladores são offline:
  - **AT**: atualiza pelo painel;
  - **MN**: só atualiza rodando o instalador.
- [ ] Se houver computador no totem, o **SSC Impressão do Totem** do sistema dele.
- [ ] Se o totem for um tablet, o app **SSC Totem** (`.apk`).
- [ ] O logo da clínica (PNG, JPG ou SVG) e as cores, se a clínica quiser as próprias.
- [ ] A lista dos guichês e consultórios, com os nomes que devem aparecer na TV, e dos tipos de senha do totem (Normal, Preferencial, Exames…).
- [ ] A lista das pessoas da equipe (nome e função) e dos profissionais, se a clínica usar a agenda.
- [ ] Um pen drive ou uma pasta da rede para a cópia do backup, e uma senha para protegê-la. **Combine com a clínica quem guarda essa senha.**
- [ ] O [Termo de entrega e aceite](../comercial/TERMO-DE-ENTREGA-E-ACEITE.md), para assinar no fim.

## 2. O servidor

Escolha um computador que fique ligado durante todo o expediente, com cabo de rede de preferência. Os outros computadores, a TV e o totem só abrem o endereço dele no navegador.

**Windows 10 ou 11 (64 bits):**

1. Dois cliques no `SSC-Instalador-Windows-<versão>-<edição>.exe`. Se aparecer "O Windows protegeu o computador", clique em **Mais informações › Executar assim mesmo**.
2. Aceite os Termos.
3. Preencha o nome da clínica, o logo e a paleta de cores. Tudo isso pode ser mudado depois no painel.
4. Na página da rede, deixe **Manter sempre este IP** desmarcado, a menos que a clínica não tenha acesso ao roteador. O melhor é reservar o IP no roteador (veja o passo 3).
5. Mantenha as portas **3000** e **3443**, se o instalador não avisar que outro programa já usa uma delas.
6. **Anote o usuário e a senha inicial do administrador** mostrados no fim. Eles também ficam em `C:\SSC\dados\PRIMEIRO-ACESSO.txt`.

**Linux:**

1. Rode `sudo sh SSC-Linux-<arq>-<versão>-<edição>.run` e responda às perguntas.
2. A senha inicial aparece num quadro no fim e fica em `/var/lib/ssc/PRIMEIRO-ACESSO.txt`.

## 3. O IP do servidor

As TVs, os totens e os tablets guardam o endereço do servidor. Se o IP mudar, eles precisam ser ajustados.

- [ ] **Reserve o IP do servidor no roteador** (reserva de DHCP, pelo endereço MAC). É o jeito mais estável.
- Sem acesso ao roteador, use no painel *Configurações › Rede › Manter sempre este IP* (só no Windows).
- Clínica com mais de uma sub-rede ou com VPN: libere a outra faixa no firewall, como mostra o README (seção "IP do servidor").

## 4. Primeiro acesso e cadastros

Abra o atalho **SSC - Painel** na área de trabalho do servidor, ou `http://IP:3000/painel` em outro computador, e entre como `admin` com a senha inicial. O painel pede uma senha nova.

- [ ] **Configurações › Clínica:** o nome da clínica e, se ela atende de madrugada, a hora em que o dia de atendimento começa.
- [ ] **Configurações › Aparência:** o logo, as cores e o modo da TV e do totem.
- [ ] **Guichês e consultórios:** com os nomes exatos que a TV deve mostrar e falar.
- [ ] **Tipos de senha:** os botões do totem, com a letra de cada um.
- [ ] **Profissionais**, com o consultório de cada um, se a clínica usar a agenda.
- [ ] **Usuários:** um login por pessoa, com o perfil certo (atendente, gerente ou administrador). Cada um cria a própria senha no primeiro acesso. Deixe ao menos **dois administradores**, para a clínica não ficar trancada se um esquecer a senha.
- [ ] **Configurações › Privacidade (LGPD) e segurança:** o prazo para apagar os nomes dos pacientes (padrão: 1 ano), como a clínica decidir.

## 5. A TV

1. **TVs** (no menu): cadastre cada TV, com os guichês e consultórios que ela chama e o estilo da tela.
2. No computador ligado à TV, use o atalho do **modo quiosque**, em *Configurações › Impressoras do totem*, escolhendo **Abrir › Só a TV** e, em **Qual TV**, a TV cadastrada. Ou abra `http://IP:3000/tv/?tela=<endereço>&som=auto` no Chrome em tela cheia.
3. No Windows, instale a voz **Português (Brasil)** (*Configurações › Hora e idioma › Fala*), se ainda não houver.

- [ ] Chame uma senha de teste e confira a campainha, a voz, o nome do local e o volume.

## 6. O totem

Escolha um dos caminhos da impressão em *Configurações › Totem › Impressão da senha*.

- **Computador com impressora (USB ou instalada):**
  1. Instale nele o **SSC Impressão do Totem**.
  2. Em *Configurações › Impressoras do totem*, o computador aparece em alguns segundos. Confira o IP e clique em **Aprovar**.
  3. Escolha a impressora e o papel (58 ou 80 mm) e use **Imprimir teste**.
  4. Abra o totem com o atalho do modo quiosque.
- **Tablet Android:**
  1. Instale o app **SSC Totem** e escolha-o como **app de início** do Android.
  2. Use **Fixar o totem na tela** nas configurações do app (5 toques no canto de cima, à esquerda).
  3. No painel, confira se o **código de verificação** é o mesmo das configurações do app e clique em **Aprovar**.
  4. Escolha a impressora do tablet e use **Imprimir teste**.
  5. Nas configurações do app, defina um **PIN das configurações**: sem ele, quem descobrir os toques no canto pode trocar o servidor do tablet.
- **Térmica de rede (porta 9100):** em *Configurações › Impressoras do totem*, use **Procurar na rede** e depois **Imprimir teste**.

- [ ] Tire uma senha de cada tipo no totem: ela sai impressa, aparece na fila do Atendimento e é chamada na TV.
- [ ] Tire o papel da impressora e tire uma senha: o totem mostra a senha na tela, com o aviso.

## 7. Os computadores da recepção e dos consultórios

1. Em cada um, abra `http://IP:3000/painel` e crie um atalho na área de trabalho. Para o app instalável, use o HTTPS: veja `http://IP:3000/certificado`.
2. Na tela **Atendimento**, escolha o local daquele computador (Guichê 1, Consultório 2…). A escolha fica salva nele.
3. Imprima o [Guia da recepção](GUIA-DA-RECEPCAO.md) e deixe ao lado de cada computador.

## 8. Backups

O SSC faz um backup por dia sozinho. A cópia para fora do servidor é o que salva a clínica se o servidor quebrar.

- [ ] Em *Configurações › Backups*, escolha a pasta da cópia: um pen drive que fique no servidor, ou uma pasta de outro computador da rede.
- [ ] Clique em **Proteger com senha** e defina a senha combinada. **Sem ela, a cópia não abre em outro computador.** Os backups levam os dados dos pacientes e o certificado da clínica.
- [ ] Clique em **Copiar agora** e confira se o backup de hoje aparece na lista como **Servidor e cópia**.
- [ ] Mostre à clínica o roteiro "O servidor queimou" ([SEGURANCA.md](SEGURANCA.md), seção 4.1).

## 9. Conferência final

- [ ] Reinicie o servidor e confira se o SSC volta sozinho, com a TV e o totem reconectando.
- [ ] Atenda uma senha de ponta a ponta:
  1. Tire a senha no totem.
  2. Chame-a no guichê.
  3. Encaminhe-a ao consultório.
  4. Chame-a no consultório.
  5. Finalize.
- [ ] Abra **Relatórios › Hoje** e confira se o atendimento de teste aparece.
- [ ] Em *Configurações › Atualizações*, anote a versão instalada. Na edição AT, deixe a consulta automática ligada se o servidor tiver internet.
- [ ] Em *Configurações › Diagnóstico para o suporte*, baixe o diagnóstico e guarde com o registro da instalação.
- [ ] Apague as senhas de teste, se a clínica preferir: **Senhas do dia**, cancelar.
- [ ] Assine o Termo de entrega com o responsável da clínica.

## Problemas comuns

| Problema | O que fazer |
|---|---|
| Outro computador não abre `http://IP:3000` | Confira se os dois estão na mesma rede e se o firewall do servidor foi liberado pelo instalador. Em rede com outra sub-rede, veja o passo 3. |
| A TV não fala | Toque na TV uma vez, ou use `som=auto` no endereço. No Windows, instale a voz em português. |
| O computador ou o tablet do totem não aparece para aprovar | Confira se ele está na mesma rede do servidor. No tablet, digite o endereço do servidor nas configurações do app. |
| A senha sai cortada ou com papel a mais | No computador do totem, troque **Como imprimir** para **pelo driver** ou para a linguagem da impressora e use **Imprimir teste**. |
| O IP do servidor mudou | O painel avisa o administrador. Reserve o IP no roteador e ajuste o endereço nas TVs, nos totens e nos tablets. |
