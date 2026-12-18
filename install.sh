#!/usr/bin/env bash
# SSC — Sistema de Senhas de Consultórios/Clínicas
# Instalador para Linux (Debian, Ubuntu, Mint, Fedora, RHEL e derivados; x64 ou arm64).
#
# Normalmente ele vem DENTRO do pacote offline SSC-Linux-<arq>-<versão>-<edição>.run (gerado por "npm run empacotar"):
#   sudo sh SSC-Linux-x64-2.27.0-AT.run
# Nesse modo nada é baixado da internet: o Node.js e o SSC já vêm no pacote.
#
# Sem pacote (só se o repositório estiver acessível pela internet), ele baixa tudo:
#   curl -fsSL https://raw.githubusercontent.com/Ep3rii/ssc/main/install.sh | sudo bash
#
# O que ele faz:
#   - instala o Node.js (LTS) só para o SSC, em /opt/ssc/node (não mexe no Node do sistema);
#   - instala o SSC em /opt/ssc/app;
#   - guarda os dados em /var/lib/ssc (preservados nas atualizações);
#   - cria o serviço "ssc" (inicia junto com o computador) e libera as portas no firewall;
#   - liga o HTTPS automático (certificado próprio da clínica) para o app instalável (PWA);
#   - pede o aceite dos Termos de Licença de Uso (de novo só quando a versão dos Termos muda) e o registra;
#   - pergunta o nome da clínica, o logo e a paleta de cores (Enter pula; muda depois no painel);
#   - mostra o usuário e a senha inicial do administrador (gerada aleatoriamente nesta instalação).
# Para remover: sudo sh /opt/ssc/desinstalar.sh
#
# Opções (variáveis de ambiente, todas opcionais):
#   SSC_PORTA=3000        porta das telas (HTTP); sem ela, o instalador pergunta (padrão 3000, ou a de antes numa atualização)
#   SSC_PORTA_HTTPS=3443  porta do endereço seguro (HTTPS); porta ocupada por outro programa: usa a próxima livre
#   SSC_VERSAO=v2.53.0    versão a baixar no modo pela internet (padrão: a mais recente)
#   SSC_NODE=24           linha LTS do Node.js no modo pela internet
#   SSC_NOME_CLINICA="Clínica Sol"  SSC_LOGO=/caminho/logo.png  SSC_PALETA=vinho (ou 1 a 8)
#   SSC_COR_PRINCIPAL=#123456 SSC_COR_DESTAQUE=#0A7D6B SSC_COR_TERCIARIA=#1F5FD6   cores da paleta "personalizada"
#   SSC_ACEITAR_TERMOS=1  declara que leu e aceita os Termos de Licença de Uso (obrigatória sem terminal ou com SSC_SEM_PERGUNTAS)
#   SSC_INSTALACAO_LIMPA=1  começa do zero: guarda os dados atuais numa pasta ao lado e cria dados novos
#                         (sem ela, o instalador pergunta, com "não" como padrão; sem terminal, mantém os dados)
#   SSC_EDICAO=AT         edição: AT (padrão; o painel avisa e prepara as versões novas) ou MN (manual, nunca procura
#                         versões novas). Os instaladores .run já trazem a edição no nome (ex.: SSC-Linux-x64-2.27.0-MN.run)
#   SSC_SEM_PERGUNTAS=1   instala sem perguntar nada (usa só as variáveis acima)
set -euo pipefail

readonly REPOSITORIO="Ep3rii/ssc"
readonly PREFIXO="/opt/ssc"
readonly DADOS="/var/lib/ssc"
readonly PORTA_PADRAO=3000
readonly PORTA_HTTPS_PADRAO=3443
readonly LINHA_DO_NODE="${SSC_NODE:-24}"
readonly NODE_BIN="$PREFIXO/node/bin/node"
readonly SERVIDOR="$PREFIXO/app/server/index.js"
readonly ESPERA_DO_SERVIDOR_S=30
readonly REGISTRO_DO_ACEITE="$DADOS/termos-aceitos.txt"
readonly EDICAO="${SSC_EDICAO:-AT}"
readonly TERMOS_NA_INTERNET="https://github.com/$REPOSITORIO/blob/main/TERMOS-DE-LICENCA.md"

readonly AZUL=$'\033[1;36m' VERDE=$'\033[1;32m' VERMELHO=$'\033[1;31m' AMARELO=$'\033[1;33m' NEGRITO=$'\033[1m' NORMAL=$'\033[0m'

# preenchidos durante a instalação
VERSAO="${SSC_VERSAO:-}"
PORTA=""
PORTA_HTTPS=""
ARQUITETURA=""
ARQUIVO_DO_NODE=""
PASTA_TEMPORARIA=""
TEM_SYSTEMD=0
FORMA_DO_ACEITE=""
VERSAO_DOS_TERMOS=""
INSTALACAO_LIMPA=0
# 1 quando a versão anterior ficou em $PREFIXO.anterior, para voltar a ela se a nova não responder
TEM_ANTERIOR=0

mensagem() { printf '%s==>%s %s\n' "$AZUL" "$NORMAL" "$*"; }
sucesso() { printf '%s✔%s  %s\n' "$VERDE" "$NORMAL" "$*"; }
falhar() {
  printf '%sErro:%s %s\n' "$VERMELHO" "$NORMAL" "$*" >&2
  exit 1
}

exigir_comando() {
  command -v "$1" >/dev/null 2>&1 || falhar "o comando '$1' não foi encontrado. Instale-o (ex.: sudo apt install $1) e rode de novo."
}

exigir_porta() {
  local nome="$1" valor="$2"
  case "$valor" in
    '' | *[!0-9]*) falhar "$nome inválida: recebido '$valor', esperado um número de porta (ex.: 3000)." ;;
  esac
  [ "$valor" -ge 1 ] && [ "$valor" -le 65535 ] || falhar "$nome inválida: recebido '$valor', esperado de 1 a 65535."
}

detectar_arquitetura() {
  case "$(uname -m)" in
    x86_64 | amd64) ARQUITETURA=x64 ;;
    aarch64 | arm64) ARQUITETURA=arm64 ;;
    *) falhar "arquitetura $(uname -m) não suportada (use um computador x64 ou arm64)." ;;
  esac
}

validar_ambiente() {
  [ "$(id -u)" -eq 0 ] || falhar "rode como administrador (com sudo)."
  exigir_comando tar
  detectar_arquitetura
  if [ -n "${SSC_PORTA:-}" ]; then exigir_porta SSC_PORTA "$SSC_PORTA"; fi
  if [ -n "${SSC_PORTA_HTTPS:-}" ]; then exigir_porta SSC_PORTA_HTTPS "$SSC_PORTA_HTTPS"; fi
  case "$EDICAO" in AT | MN) ;; *) falhar "SSC_EDICAO=$EDICAO inválida: use AT (com atualização) ou MN (manual)." ;; esac
  if [ -d /run/systemd/system ] && command -v systemctl >/dev/null 2>&1; then TEM_SYSTEMD=1; fi
}

# Pacote offline (.run): o Node.js e o SSC vieram na pasta indicada.
usar_pacote_local() {
  local pasta="$1"
  [ -d "$pasta" ] || falhar "pasta do pacote não encontrada: $pasta"
  ARQUIVO_DO_NODE="$(find "$pasta" -maxdepth 1 -name 'node-v*-linux-*.tar.gz' -printf '%f\n' | head -n1)"
  [ -n "$ARQUIVO_DO_NODE" ] && [ -f "$pasta/ssc-app.tar.gz" ] || falhar "pacote incompleto em $pasta: faltam o Node.js ou o ssc-app.tar.gz."
  case "$ARQUIVO_DO_NODE" in
    *"-linux-$ARQUITETURA.tar.gz") ;;
    *) falhar "este pacote é para outra arquitetura ($ARQUIVO_DO_NODE); este computador é $ARQUITETURA." ;;
  esac
  cp "$pasta/$ARQUIVO_DO_NODE" "$pasta/ssc-app.tar.gz" "$PASTA_TEMPORARIA/"
  local pacote_json
  pacote_json="$(tar -xzOf "$PASTA_TEMPORARIA/ssc-app.tar.gz" ssc/package.json)"
  VERSAO="v$(sed -n -E 's/.*"version": *"([^"]+)".*/\1/p' <<<"$pacote_json" | head -n1)"
  mensagem "Instalando o SSC $VERSAO a partir do pacote (sem internet)…"
}

descobrir_versao_mais_recente() {
  [ -n "$VERSAO" ] && return
  local resposta
  resposta="$(curl -fsSL "https://api.github.com/repos/$REPOSITORIO/releases/latest")" || true
  VERSAO="$(sed -n -E 's/.*"tag_name"[^"]*"([^"]+)".*/\1/p' <<<"$resposta" | head -n1)"
  [ -n "$VERSAO" ] || falhar "não foi possível descobrir a versão mais recente do SSC (sem internet?)."
}

# O Node.js baixado é conferido pelo SHA-256 publicado em nodejs.org.
baixar_node() {
  local base="https://nodejs.org/dist/latest-v${LINHA_DO_NODE}.x" somas linha
  mensagem "Baixando o Node.js $LINHA_DO_NODE LTS ($ARQUITETURA)…"
  somas="$(curl -fsSL "$base/SHASUMS256.txt")" || falhar "não foi possível consultar $base (sem internet?)."
  linha="$(grep -E " node-v[0-9.]+-linux-${ARQUITETURA}\.tar\.gz$" <<<"$somas" | head -n1)" || true
  [ -n "$linha" ] || falhar "Node.js $LINHA_DO_NODE não está disponível para $ARQUITETURA."
  ARQUIVO_DO_NODE="${linha##* }"
  curl -fsSL -o "$PASTA_TEMPORARIA/$ARQUIVO_DO_NODE" "$base/$ARQUIVO_DO_NODE"
  echo "${linha%% *}  $PASTA_TEMPORARIA/$ARQUIVO_DO_NODE" | sha256sum -c --status - || falhar "o arquivo do Node.js veio corrompido (SHA-256 não confere)."
  sucesso "Node.js ${ARQUIVO_DO_NODE#node-}"
}

baixar_da_internet() {
  exigir_comando curl
  exigir_comando sha256sum
  descobrir_versao_mais_recente
  baixar_node
  mensagem "Baixando o SSC $VERSAO…"
  curl -fsSL -o "$PASTA_TEMPORARIA/ssc-app.tar.gz" "https://github.com/$REPOSITORIO/releases/download/$VERSAO/ssc-app.tar.gz" ||
    falhar "não foi possível baixar o SSC $VERSAO."
}

# "Versão dos termos: X.Y": a mesma linha que server/instalacao/aceite-dos-termos.js lê e grava.
versao_nos_termos() {
  sed -n -E 's/^Versão dos termos: ([0-9]+(\.[0-9]+)+).*/\1/p' "$1" | tail -n1
}

# $1 = pergunta; responde sim só com "s" (Enter é não).
perguntar_sim_ou_nao() {
  local resposta
  printf '%s [s/N]: ' "$1" >/dev/tty
  read -r resposta </dev/tty || resposta=""
  case "$resposta" in s | S | sim | Sim | SIM) return 0 ;; *) return 1 ;; esac
}

mostrar_os_termos() {
  local leitor="cat"
  if command -v more >/dev/null 2>&1; then leitor="more"; fi
  "$leitor" "$1" </dev/tty >/dev/tty
}

# Sem o aceite, nada é instalado nem alterado. Numa atualização, só pergunta de novo se a versão dos Termos mudou.
aceitar_termos() {
  local termos="$PASTA_TEMPORARIA/TERMOS-DE-LICENCA.md" aceita=""
  tar -xzOf "$PASTA_TEMPORARIA/ssc-app.tar.gz" ssc/TERMOS-DE-LICENCA.md >"$termos" 2>/dev/null || falhar "o pacote não traz os Termos de Licença de Uso."
  VERSAO_DOS_TERMOS="$(versao_nos_termos "$termos")"
  [ -n "$VERSAO_DOS_TERMOS" ] || falhar "a versão dos Termos de Licença de Uso não foi encontrada no pacote."
  if [ -f "$REGISTRO_DO_ACEITE" ]; then aceita="$(versao_nos_termos "$REGISTRO_DO_ACEITE")"; fi
  if [ "$aceita" = "$VERSAO_DOS_TERMOS" ]; then
    sucesso "Termos de Licença de Uso $VERSAO_DOS_TERMOS já aceitos neste computador"
    return
  fi
  if [ "${SSC_ACEITAR_TERMOS:-}" = 1 ]; then
    FORMA_DO_ACEITE="pela variável SSC_ACEITAR_TERMOS=1"
    sucesso "Termos de Licença de Uso $VERSAO_DOS_TERMOS aceitos (SSC_ACEITAR_TERMOS=1)"
    return
  fi
  if [ -n "${SSC_SEM_PERGUNTAS:-}" ] || ! { : </dev/tty; } 2>/dev/null; then
    falhar "é preciso aceitar os Termos de Licença de Uso $VERSAO_DOS_TERMOS ($TERMOS_NA_INTERNET). Rode o instalador num terminal para lê-los e aceitá-los, ou, se já os leu e aceita, rode de novo com SSC_ACEITAR_TERMOS=1."
  fi
  {
    echo
    echo "${NEGRITO}Termos de Licença de Uso do SSC, versão $VERSAO_DOS_TERMOS${NORMAL}"
    echo "  Licença perpétua por unidade; versões novas e suporte pelo contrato de manutenção."
    echo "  O texto completo fica em $PREFIXO/app/TERMOS-DE-LICENCA.md depois da instalação."
  } >/dev/tty
  if perguntar_sim_ou_nao "  Ler os Termos agora?"; then mostrar_os_termos "$termos"; fi
  perguntar_sim_ou_nao "  Você aceita os Termos de Licença de Uso do SSC?" || falhar "instalação cancelada: é preciso aceitar os Termos de Licença de Uso. Nada foi alterado."
  FORMA_DO_ACEITE='na instalação, respondendo "s"'
}

# Depois de instalar os arquivos (o registro usa o Node do SSC) e de criar a pasta de dados.
registrar_aceite() {
  [ -n "$FORMA_DO_ACEITE" ] || return 0
  "$NODE_BIN" "$PREFIXO/app/server/instalacao/registrar-aceite-dos-termos.js" --pasta-de-dados "$DADOS" \
    --usuario "${SUDO_USER:-$(id -un)}" --forma "$FORMA_DO_ACEITE" >/dev/null || falhar "não foi possível registrar o aceite dos Termos."
  chown ssc: "$REGISTRO_DO_ACEITE"
  chmod 600 "$REGISTRO_DO_ACEITE"
}

# PIDs do servidor do SSC em execução. Procura em /proc, e não com ps/pkill, porque sistemas mínimos não têm o procps.
pids_do_servidor() {
  local processo linha_de_comando
  for processo in /proc/[0-9]*; do
    [ "$(stat -c %U "$processo" 2>/dev/null)" = ssc ] || continue
    linha_de_comando="$(tr '\0' ' ' 2>/dev/null <"$processo/cmdline")" || continue
    [[ "$linha_de_comando" == *"$SERVIDOR"* ]] || continue
    echo "${processo#/proc/}"
  done
}

# Sem systemd não há serviço para parar: na atualização, a versão anterior continuaria com a porta e o banco,
# a nova não subiria e a checagem de saúde passaria respondida pela antiga. Encerra e espera ela sair.
parar_servidor_sem_systemd() {
  local pids tentativa
  pids="$(pids_do_servidor)"
  [ -n "$pids" ] || return 0
  mensagem "Parando o SSC em execução…"
  # shellcheck disable=SC2086 # um PID por palavra
  kill $pids 2>/dev/null || true
  for tentativa in $(seq 1 20); do
    [ -z "$(pids_do_servidor)" ] && return 0
    [ "$tentativa" -lt 20 ] && sleep 0.5
  done
  falhar "o SSC em execução (PID $pids) não encerrou; pare-o e rode o instalador de novo."
}

parar_o_ssc() {
  if [ "$TEM_SYSTEMD" = 1 ]; then systemctl stop ssc 2>/dev/null || true; else parar_servidor_sem_systemd; fi
}

# Monta a versão nova ao lado, com a anterior ainda no ar (falta de espaço para aqui, sem mexer nela), e troca a
# pasta inteira de uma vez. A anterior fica em $PREFIXO.anterior até a nova responder; os dados ficam em $DADOS.
instalar_arquivos() {
  rm -rf "$PREFIXO.novo"
  mkdir -p "$PREFIXO.novo/node" "$PREFIXO.novo/app"
  tar -xzf "$PASTA_TEMPORARIA/$ARQUIVO_DO_NODE" -C "$PREFIXO.novo/node" --strip-components=1 \
    || { rm -rf "$PREFIXO.novo"; falhar "não foi possível extrair o Node.js (espaço em disco?). O SSC instalado continua como estava."; }
  tar -xzf "$PASTA_TEMPORARIA/ssc-app.tar.gz" -C "$PREFIXO.novo/app" --strip-components=1 \
    || { rm -rf "$PREFIXO.novo"; falhar "não foi possível extrair o SSC (espaço em disco?). O SSC instalado continua como estava."; }
  "$PREFIXO.novo/node/bin/node" -e 'process.exit(0)' || { rm -rf "$PREFIXO.novo"; falhar "o Node.js do pacote não roda neste sistema."; }
  parar_o_ssc
  rm -rf "$PREFIXO.anterior" "$PREFIXO.antigo"
  TEM_ANTERIOR=0
  if [ -d "$PREFIXO" ]; then mv "$PREFIXO" "$PREFIXO.anterior"; TEM_ANTERIOR=1; fi
  mv "$PREFIXO.novo" "$PREFIXO"
  sucesso "SSC $VERSAO instalado em $PREFIXO"
}

# A versão nova não respondeu: a anterior volta ao ar, com os mesmos dados, e a que falhou fica para o suporte.
voltar_a_versao_anterior() {
  [ "$TEM_ANTERIOR" = 1 ] || falhar "o SSC não respondeu na porta $PORTA em ${ESPERA_DO_SERVIDOR_S}s. Veja: journalctl -u ssc -n 50 (ou $DADOS/servidor.log)"
  mensagem "A versão $VERSAO não respondeu: voltando à versão anterior…"
  parar_o_ssc
  rm -rf "$PREFIXO.falhou"
  mv "$PREFIXO" "$PREFIXO.falhou"
  mv "$PREFIXO.anterior" "$PREFIXO"
  if [ "$TEM_SYSTEMD" = 1 ]; then systemctl start ssc; else iniciar_sem_systemd; fi
  falhar "a versão $VERSAO não respondeu e a versão anterior foi restaurada, com os mesmos dados. A que falhou ficou em $PREFIXO.falhou. Veja: journalctl -u ssc -n 50 (ou $DADOS/servidor.log)"
}

# Instalação limpa: só faz sentido havendo dados; o padrão é mantê-los (Enter é não).
escolher_instalacao_limpa() {
  [ -d "$DADOS" ] && [ -n "$(ls -A "$DADOS" 2>/dev/null)" ] || return 0
  if [ "${SSC_INSTALACAO_LIMPA:-}" = 1 ]; then INSTALACAO_LIMPA=1; return 0; fi
  if [ -n "${SSC_SEM_PERGUNTAS:-}" ] || ! { : </dev/tty; } 2>/dev/null; then return 0; fi
  echo
  echo "   O SSC já tem dados neste computador ($DADOS). Numa atualização, eles são mantidos."
  echo "   A instalação limpa começa do zero: agenda, senhas, cadastros, usuários e configurações novos."
  echo "   Os dados atuais não são apagados: ficam guardados numa pasta ao lado, com a data de hoje."
  perguntar_sim_ou_nao "Fazer uma instalação limpa?" || return 0
  perguntar_sim_ou_nao "Confirma? O SSC vai começar sem nenhum dado e com uma senha nova de administrador" || return 0
  INSTALACAO_LIMPA=1
}

# Com o SSC parado: a pasta de dados vira a cópia guardada. As portas são do computador, não da clínica, e seguem.
separar_dados_anteriores() {
  local guardada
  [ "$INSTALACAO_LIMPA" = 1 ] || return 0
  guardada="$DADOS-antes-da-instalacao-limpa-$(date +%Y%m%d-%H%M%S)"
  mv "$DADOS" "$guardada" || falhar "não foi possível mover $DADOS para $guardada."
  mkdir -p "$DADOS"
  if [ -f "$guardada/portas.conf" ]; then cp -p "$guardada/portas.conf" "$DADOS/portas.conf"; fi
  sucesso "Instalação limpa: os dados anteriores foram guardados em $guardada"
}

# O serviço roda com um usuário próprio, sem login; só ele lê os dados dos pacientes.
preparar_usuario_e_dados() {
  if ! id ssc >/dev/null 2>&1; then
    useradd --system --home-dir "$DADOS" --no-create-home --shell "$(command -v nologin || echo /usr/sbin/nologin)" ssc
  fi
  mkdir -p "$DADOS"
  chown -R ssc: "$DADOS"
  chmod 700 "$DADOS"
  find "$DADOS" -type f -exec chmod 600 {} + 2>/dev/null || true
}

# A porta está livre? O Node do pacote tenta abri-la (a versão anterior do SSC já foi parada).
porta_livre() {
  "$NODE_BIN" -e "const s = require('net').createServer(); s.once('error', () => process.exit(1));
    s.listen(Number(process.argv[1]), '0.0.0.0', () => s.close(() => process.exit(0)));" "$1" 2>/dev/null
}

# A partir de $1, a primeira porta livre que não seja $2.
proxima_porta_livre() {
  local porta="$1" evitar="${2:-}"
  while [ "$porta" -le 65535 ]; do
    if [ "$porta" != "$evitar" ] && porta_livre "$porta"; then
      echo "$porta"
      return
    fi
    porta=$((porta + 1))
  done
  falhar "nenhuma porta livre a partir de $1."
}

# Numa atualização, a porta de antes (TV, totem e atalhos já usam ela). $1 = PORT ou SSC_PORTA_HTTPS.
porta_anterior() {
  local chave="$1"
  if [ -f "$DADOS/portas.conf" ]; then
    sed -n "s/^$chave=//p" "$DADOS/portas.conf" | head -n1
  elif [ -f /etc/systemd/system/ssc.service ]; then
    sed -n "s/^Environment=$chave=//p" /etc/systemd/system/ssc.service | head -n1
  fi
}

# $1 = rótulo, $2 = sugerida. Enter mantém a sugerida.
perguntar_porta() {
  local resposta
  while true; do
    printf '  %s [%s]: ' "$1" "$2" >/dev/tty
    read -r resposta </dev/tty || resposta=""
    resposta="${resposta:-$2}"
    case "$resposta" in
      '' | *[!0-9]*) echo "  Digite só números (ex.: $2)." >/dev/tty ;;
      *) if [ "$resposta" -ge 1 ] && [ "$resposta" -le 65535 ]; then
           echo "$resposta"
           return
         fi
         echo "  Use um número de 1 a 65535." >/dev/tty ;;
    esac
  done
}

# Uma porta: a pedida, ou, se outro programa já a usa, a próxima livre (perguntando, quando há terminal).
# $1 = rótulo, $2 = sugerida, $3 = porta já escolhida para a outra função, $4 = 1 se pode perguntar.
escolher_uma_porta() {
  local rotulo="$1" porta="$2" evitar="$3" interativo="$4" livre
  while true; do
    if [ "$interativo" = 1 ]; then porta="$(perguntar_porta "$rotulo" "$porta")"; fi
    if [ "$porta" != "$evitar" ] && porta_livre "$porta"; then
      echo "$porta"
      return
    fi
    livre="$(proxima_porta_livre "$((porta + 1))" "$evitar")"
    printf '%s!%s  a porta %s já está em uso; ' "$AMARELO" "$NORMAL" "$porta" >&2
    if [ "$interativo" != 1 ]; then
      echo "o SSC vai usar a $livre." >&2
      echo "$livre"
      return
    fi
    echo "a $livre está livre (Enter para usá-la)." >&2
    porta="$livre"
  done
}

# Portas das telas (HTTP) e do endereço seguro (HTTPS): pré-definidas, mas editáveis; guardadas para a próxima atualização.
escolher_portas() {
  local pode_perguntar=0 sugerida sugerida_https
  if [ -z "${SSC_SEM_PERGUNTAS:-}" ] && { : </dev/tty; } 2>/dev/null; then pode_perguntar=1; fi
  sugerida="${SSC_PORTA:-$(porta_anterior PORT)}"
  sugerida_https="${SSC_PORTA_HTTPS:-$(porta_anterior SSC_PORTA_HTTPS)}"
  if [ "$pode_perguntar" = 1 ]; then echo "Portas do SSC (Enter mantém a sugerida; a TV e o totem usam http://IP:PORTA):" >/dev/tty; fi
  # porta passada por variável não é perguntada
  PORTA="$(escolher_uma_porta 'Porta das telas (HTTP)' "${sugerida:-$PORTA_PADRAO}" '' "$([ -n "${SSC_PORTA:-}" ] && echo 0 || echo "$pode_perguntar")")"
  PORTA_HTTPS="$(escolher_uma_porta 'Porta segura (HTTPS)' "${sugerida_https:-$PORTA_HTTPS_PADRAO}" "$PORTA" \
    "$([ -n "${SSC_PORTA_HTTPS:-}" ] && echo 0 || echo "$pode_perguntar")")"
  printf 'PORT=%s\nSSC_PORTA_HTTPS=%s\n' "$PORTA" "$PORTA_HTTPS" >"$DADOS/portas.conf"
  chown ssc: "$DADOS/portas.conf"
  chmod 600 "$DADOS/portas.conf"
  sucesso "portas: $PORTA (telas) e $PORTA_HTTPS (endereço seguro)"
}

# Nome, logo e paleta, gravados na pasta de dados para o servidor aplicar ao iniciar.
# Pergunta pelo terminal quando há um (mesmo em "curl | bash"); sem terminal, usa só as variáveis SSC_*.
personalizar_aparencia() {
  local programa="$PREFIXO/app/server/instalacao/personalizar-na-instalacao.js"
  if [ -z "${SSC_SEM_PERGUNTAS:-}" ] && { : </dev/tty; } 2>/dev/null; then
    "$NODE_BIN" "$programa" --pasta-de-dados "$DADOS" --perguntar </dev/tty || true
  else
    "$NODE_BIN" "$programa" --pasta-de-dados "$DADOS" || true
  fi
  chown -R ssc: "$DADOS"
  find "$DADOS" -maxdepth 1 -name 'personalizacao-*' -exec chmod 600 {} +
}

criar_servico_systemd() {
  cat >/etc/systemd/system/ssc.service <<UNIDADE
[Unit]
Description=SSC - Sistema de Senhas de Consultorios/Clinicas
After=network-online.target
Wants=network-online.target

[Service]
User=ssc
Group=ssc
WorkingDirectory=$PREFIXO/app
Environment=NODE_ENV=production
Environment=PORT=$PORTA
Environment=SSC_DATA_DIR=$DADOS
Environment=SSC_HTTPS=auto
Environment=SSC_PORTA_HTTPS=$PORTA_HTTPS
Environment=SSC_EDICAO=$EDICAO
ExecStart=$NODE_BIN --disable-warning=ExperimentalWarning $SERVIDOR
Restart=always
RestartSec=3
# isolamento: sem privilégios extras, sistema somente leitura (exceto a pasta de dados),
# sem acesso às pastas pessoais e arquivos criados só para o próprio serviço
UMask=0077
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=$DADOS
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
LockPersonality=true
# AF_NETLINK: necessário para listar os IPs da máquina (certificado HTTPS e endereços mostrados)
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK

[Install]
WantedBy=multi-user.target
UNIDADE
  systemctl daemon-reload
  systemctl enable --now ssc >/dev/null 2>&1
  sucesso "serviço 'ssc' ativo (inicia junto com o computador)"
}

# Roda o comando em segundo plano numa sessão própria (setsid): fechar o terminal da instalação
# não derruba o SSC. Sem setsid, fica o modo antigo (segundo plano com nohup).
em_segundo_plano() {
  if command -v setsid >/dev/null 2>&1; then
    setsid -f "$@"
  else
    nohup "$@" &
  fi
}

# Sem systemd (ex.: contêiner): inicia agora em segundo plano, com arquivos visíveis só para o serviço.
iniciar_sem_systemd() {
  umask 077
  local ambiente="PORT=$PORTA SSC_DATA_DIR=$DADOS SSC_HTTPS=auto SSC_PORTA_HTTPS=$PORTA_HTTPS SSC_EDICAO=$EDICAO"
  if command -v runuser >/dev/null 2>&1; then
    # shellcheck disable=SC2086 # $ambiente são várias atribuições VAR=valor, sem espaços nos valores
    em_segundo_plano runuser -u ssc -- env $ambiente "$NODE_BIN" --disable-warning=ExperimentalWarning "$SERVIDOR" >>"$DADOS/servidor.log" 2>&1 </dev/null
  elif command -v su >/dev/null 2>&1; then
    em_segundo_plano su -s /bin/sh ssc -c "$ambiente exec '$NODE_BIN' --disable-warning=ExperimentalWarning '$SERVIDOR'" >>"$DADOS/servidor.log" 2>&1 </dev/null
  else
    falhar "sem systemd e sem 'runuser'/'su' para iniciar o serviço: instale o pacote util-linux e rode de novo."
  fi
  mensagem "Este sistema não usa systemd: o SSC foi iniciado agora, mas não vai iniciar sozinho no próximo boot."
}

# Libera as portas só quando o firewall está ligado; o resultado do status é lido antes, sem pipe
# (com pipefail, "ufw status | grep -q" pode falhar à toa quando o grep termina antes do ufw).
liberar_firewall() {
  local situacao_do_ufw=""
  if command -v ufw >/dev/null 2>&1; then situacao_do_ufw="$(ufw status 2>/dev/null || true)"; fi
  if grep -q "Status: active" <<<"$situacao_do_ufw"; then
    ufw allow "$PORTA/tcp" comment 'SSC' >/dev/null
    ufw allow "$PORTA_HTTPS/tcp" comment 'SSC HTTPS' >/dev/null
    sucesso "portas $PORTA e $PORTA_HTTPS liberadas no firewall (ufw)"
  elif command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
    firewall-cmd --permanent --add-port="$PORTA/tcp" --add-port="$PORTA_HTTPS/tcp" >/dev/null
    firewall-cmd --reload >/dev/null
    sucesso "portas $PORTA e $PORTA_HTTPS liberadas no firewall (firewalld)"
  fi
}

criar_desinstalador() {
  cat >"$PREFIXO/desinstalar.sh" <<DESINSTALADOR
#!/bin/sh
# SSC - desinstalador. Uso: sudo sh $PREFIXO/desinstalar.sh   (os dados em $DADOS são mantidos;
# para apagá-los também: sudo sh $PREFIXO/desinstalar.sh --apagar-dados)
[ "\$(id -u)" -eq 0 ] || { echo "Rode como administrador: sudo sh \$0" >&2; exit 1; }
if command -v systemctl >/dev/null 2>&1; then
  systemctl disable --now ssc 2>/dev/null || true
  rm -f /etc/systemd/system/ssc.service
  systemctl daemon-reload 2>/dev/null || true
fi
# sem systemd o SSC roda solto: encerra pelo /proc (sistemas mínimos não têm pkill)
for p in /proc/[0-9]*; do
  case "\$(tr '\\0' ' ' 2>/dev/null < "\$p/cmdline")" in *"$SERVIDOR"*) kill "\${p#/proc/}" 2>/dev/null ;; esac
done
if command -v ufw >/dev/null 2>&1; then ufw delete allow $PORTA/tcp >/dev/null 2>&1; ufw delete allow $PORTA_HTTPS/tcp >/dev/null 2>&1; fi
if command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
  firewall-cmd --permanent --remove-port=$PORTA/tcp --remove-port=$PORTA_HTTPS/tcp >/dev/null 2>&1; firewall-cmd --reload >/dev/null 2>&1
fi
rm -rf "$PREFIXO"
if [ "\${1:-}" = "--apagar-dados" ]; then
  rm -rf "$DADOS"; userdel ssc 2>/dev/null || true
  echo "SSC removido, inclusive os dados."
else
  echo "SSC removido. Os dados continuam em $DADOS (para apagar: sudo rm -rf $DADOS)."
fi
DESINSTALADOR
  chmod 700 "$PREFIXO/desinstalar.sh"
}

servidor_respondeu() {
  local tentativa
  for tentativa in $(seq 1 "$ESPERA_DO_SERVIDOR_S"); do
    if "$NODE_BIN" -e "fetch('http://127.0.0.1:$PORTA/api/config').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" 2>/dev/null; then return 0; fi
    [ "$tentativa" -lt "$ESPERA_DO_SERVIDOR_S" ] && sleep 1
  done
  return 1
}

# Só depois de a versão nova responder a anterior é apagada; senão, ela volta.
esperar_servidor() {
  if servidor_respondeu; then rm -rf "$PREFIXO.anterior"; else voltar_a_versao_anterior; fi
}

# A senha inicial só existe no arquivo protegido da pasta de dados (o servidor nunca a envia nem a registra no log).
mostrar_primeiro_acesso() {
  local senha=""
  if [ -f "$DADOS/PRIMEIRO-ACESSO.txt" ]; then
    senha="$(sed -n 's/^Senha inicial: *//p' "$DADOS/PRIMEIRO-ACESSO.txt" | tr -d '\r' | head -n1)"
  fi
  if [ -z "$senha" ]; then
    echo "   Administrador: use a senha que já foi definida (os dados foram mantidos)."
    return
  fi
  printf '   %s┌──────────────── PRIMEIRO ACESSO DO ADMINISTRADOR ────────────────┐%s\n' "$AMARELO" "$NORMAL"
  printf '   %s│%s  Usuário: %sadmin%s\n' "$AMARELO" "$NORMAL" "$NEGRITO" "$NORMAL"
  printf '   %s│%s  Senha:   %s%s%s\n' "$AMARELO" "$NORMAL" "$NEGRITO" "$senha" "$NORMAL"
  printf '   %s│%s  Anote. No primeiro login o sistema pede uma senha nova.\n' "$AMARELO" "$NORMAL"
  printf '   %s│%s  Também em %s/PRIMEIRO-ACESSO.txt (apagado após a troca).\n' "$AMARELO" "$NORMAL" "$DADOS"
  printf '   %s└──────────────────────────────────────────────────────────────────┘%s\n' "$AMARELO" "$NORMAL"
}

mostrar_resumo() {
  local ip
  ip="$(hostname -I 2>/dev/null | awk '{print $1}')" || ip=""
  ip="${ip:-IP-DESTE-COMPUTADOR}"
  echo
  sucesso "SSC $VERSAO $EDICAO no ar!"
  echo
  mostrar_primeiro_acesso
  echo
  echo "   Painel:  http://$ip:$PORTA/painel"
  echo "   TV:      http://$ip:$PORTA/tv"
  echo "   Totem:   http://$ip:$PORTA/totem"
  echo "   Seguro (HTTPS) e app instalável: https://$ip:$PORTA_HTTPS/painel"
  echo "            cada aparelho confia uma vez no certificado da clínica: http://$ip:$PORTA/certificado"
  echo
  echo "   Aparência (logo, cores e nome): painel › Configurações › Aparência"
  echo "   Dados:   $DADOS   (backup automático diário em $DADOS/backups; copie para fora deste computador)"
  echo "   Licença: Termos de Licença de Uso $VERSAO_DOS_TERMOS aceitos ($PREFIXO/app/TERMOS-DE-LICENCA.md; registro em $REGISTRO_DO_ACEITE)"
  if [ "$TEM_SYSTEMD" = 1 ]; then echo "   Serviço: sudo systemctl status ssc  |  logs: journalctl -u ssc -f"; fi
  if [ "$EDICAO" = MN ]; then
    echo "   Atualizar: edição MN (manual): rode o instalador da versão nova (os dados são mantidos)."
  else
    echo "   Atualizar: edição AT: o painel avisa a versão nova e a baixa para o servidor (Configurações › Atualizações)."
  fi
  echo "   Remover:   sudo sh $PREFIXO/desinstalar.sh"
  echo
}

# Uso: install.sh [--local <pasta com node-*.tar.gz e ssc-app.tar.gz>]
principal() {
  validar_ambiente
  PASTA_TEMPORARIA="$(mktemp -d)"
  trap 'rm -rf "$PASTA_TEMPORARIA"' EXIT
  if [ "${1:-}" = "--local" ]; then usar_pacote_local "${2:-}"; else baixar_da_internet; fi
  aceitar_termos
  escolher_instalacao_limpa
  instalar_arquivos
  separar_dados_anteriores
  preparar_usuario_e_dados
  registrar_aceite
  escolher_portas
  personalizar_aparencia
  if [ "$TEM_SYSTEMD" = 1 ]; then criar_servico_systemd; else iniciar_sem_systemd; fi
  liberar_firewall
  criar_desinstalador
  esperar_servidor
  mostrar_resumo
}

principal "$@"
