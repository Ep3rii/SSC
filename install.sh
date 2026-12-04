#!/usr/bin/env bash
# SSC — Sistema de Senhas de Consultórios/Clínicas
# Instalador para Linux (Debian, Ubuntu, Mint, Fedora, RHEL e derivados; x64 ou arm64).
#
# Normalmente ele vem DENTRO do pacote offline SSC-Linux-<arq>.run (gerado por "npm run empacotar"):
#   sudo sh SSC-Linux-x64.run
# Nesse modo nada é baixado da internet: o Node.js e o SSC já vêm no pacote.
#
# Sem pacote (repositório acessível pela internet), ele baixa tudo:
#   curl -fsSL https://raw.githubusercontent.com/Ep3rii/ssc/main/install.sh | sudo bash
#
# O que ele faz:
#   - instala o Node.js (LTS) só para o SSC, em /opt/ssc/node (não mexe no Node do sistema);
#   - instala o SSC em /opt/ssc/app;
#   - guarda os dados em /var/lib/ssc (preservados nas atualizações);
#   - cria o serviço "ssc" (inicia junto com o computador) e libera as portas no firewall;
#   - liga o HTTPS automático (certificado próprio da clínica) para o app instalável (PWA);
#   - mostra o usuário e a senha inicial do administrador (gerada aleatoriamente nesta instalação).
# Para remover: sudo sh /opt/ssc/desinstalar.sh
#
# Opções (variáveis de ambiente, todas opcionais):
#   SSC_PORTA=3000        porta das telas (HTTP)
#   SSC_PORTA_HTTPS=3443  porta do endereço seguro (HTTPS)
#   SSC_VERSAO=v2.2.1   instala uma versão específica (padrão: a mais recente)
#   SSC_NODE=24         linha LTS do Node.js
set -euo pipefail

REPO="Ep3rii/ssc"
# modo offline: install.sh --local <pasta com node-*.tar.gz e ssc-app.tar.gz>
LOCAL=""
if [ "${1:-}" = "--local" ]; then LOCAL="${2:-}"; [ -d "$LOCAL" ] || { echo "pasta do pacote não encontrada" >&2; exit 1; }; fi
PREFIXO="/opt/ssc"
DADOS="/var/lib/ssc"
PORTA="${SSC_PORTA:-3000}"
PORTA_HTTPS="${SSC_PORTA_HTTPS:-3443}"
VERSAO="${SSC_VERSAO:-}"
NODE_LINHA="${SSC_NODE:-24}"

msg()  { printf '\033[1;36m==>\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m✔\033[0m  %s\n' "$*"; }
erro() { printf '\033[1;31mErro:\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || erro "rode como administrador (com sudo)."
for c in tar; do
  command -v "$c" >/dev/null 2>&1 || erro "o comando '$c' não foi encontrado. Instale-o (ex.: sudo apt install $c) e rode de novo."
done
case "$(uname -m)" in
  x86_64|amd64)  ARQ=x64 ;;
  aarch64|arm64) ARQ=arm64 ;;
  *) erro "arquitetura $(uname -m) não suportada (use um computador x64 ou arm64)." ;;
esac
case "$PORTA" in ''|*[!0-9]*) erro "SSC_PORTA inválida: $PORTA" ;; esac
case "$PORTA_HTTPS" in ''|*[!0-9]*) erro "SSC_PORTA_HTTPS inválida: $PORTA_HTTPS" ;; esac

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [ -n "$LOCAL" ]; then
  # ---------- pacote offline: usa os arquivos que vieram nele ----------
  ARQUIVO_NODE="$(cd "$LOCAL" && ls node-v*-linux-*.tar.gz 2>/dev/null | head -n1)" || true
  [ -n "$ARQUIVO_NODE" ] && [ -f "$LOCAL/ssc-app.tar.gz" ] || erro "pacote incompleto."
  case "$ARQUIVO_NODE" in *"-linux-$ARQ.tar.gz") ;; *) erro "este pacote é para outra arquitetura ($ARQUIVO_NODE); este computador é $ARQ." ;; esac
  cp "$LOCAL/$ARQUIVO_NODE" "$LOCAL/ssc-app.tar.gz" "$TMP/"
  VERSAO="v$(tar -xzOf "$TMP/ssc-app.tar.gz" ssc/package.json | grep -m1 '"version"' | sed -E 's/.*"version": *"([^"]+)".*/\1/')"
  msg "Instalando o SSC $VERSAO a partir do pacote (sem internet)…"
else
# ---------- 1. versão do SSC ----------
for c in curl sha256sum; do
  command -v "$c" >/dev/null 2>&1 || erro "o comando '$c' não foi encontrado. Instale-o (ex.: sudo apt install $c) e rode de novo."
done
if [ -z "$VERSAO" ]; then
  VERSAO="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" \
    | grep -m1 '"tag_name"' | sed -E 's/.*"tag_name"[^"]*"([^"]+)".*/\1/')" || true
fi
[ -n "$VERSAO" ] || erro "não foi possível descobrir a versão mais recente do SSC (sem internet?)."

# ---------- 2. Node.js (verificado pelo SHA-256 oficial) ----------
msg "Baixando o Node.js $NODE_LINHA LTS ($ARQ)…"
BASE_NODE="https://nodejs.org/dist/latest-v${NODE_LINHA}.x"
LINHA="$(curl -fsSL "$BASE_NODE/SHASUMS256.txt" | grep -E " node-v[0-9.]+-linux-${ARQ}\.tar\.gz$" | head -n1)" || true
[ -n "$LINHA" ] || erro "Node.js $NODE_LINHA não está disponível para $ARQ."
SHA_NODE="${LINHA%% *}"
ARQUIVO_NODE="${LINHA##* }"
curl -fsSL -o "$TMP/$ARQUIVO_NODE" "$BASE_NODE/$ARQUIVO_NODE"
echo "$SHA_NODE  $TMP/$ARQUIVO_NODE" | sha256sum -c --status - || erro "o arquivo do Node.js veio corrompido (SHA-256 não confere)."
ok "Node.js ${ARQUIVO_NODE#node-}"

# ---------- 3. SSC ----------
msg "Baixando o SSC $VERSAO…"
curl -fsSL -o "$TMP/ssc-app.tar.gz" "https://github.com/$REPO/releases/download/$VERSAO/ssc-app.tar.gz" \
  || erro "não foi possível baixar o SSC $VERSAO."
fi

# ---------- 4. instala (troca a pasta inteira; os dados ficam em $DADOS) ----------
TEM_SYSTEMD=0
if [ -d /run/systemd/system ] && command -v systemctl >/dev/null 2>&1; then TEM_SYSTEMD=1; fi
[ "$TEM_SYSTEMD" = 1 ] && systemctl stop ssc 2>/dev/null || true

rm -rf "$PREFIXO.novo"
mkdir -p "$PREFIXO.novo/node" "$PREFIXO.novo/app"
tar -xzf "$TMP/$ARQUIVO_NODE" -C "$PREFIXO.novo/node" --strip-components=1
tar -xzf "$TMP/ssc-app.tar.gz" -C "$PREFIXO.novo/app" --strip-components=1
"$PREFIXO.novo/node/bin/node" -e 'process.exit(0)' || erro "o Node.js baixado não roda neste sistema."
rm -rf "$PREFIXO.antigo"
[ -d "$PREFIXO" ] && mv "$PREFIXO" "$PREFIXO.antigo"
mv "$PREFIXO.novo" "$PREFIXO"
rm -rf "$PREFIXO.antigo"
ok "SSC $VERSAO instalado em $PREFIXO"

# ---------- 5. usuário do serviço e pasta de dados ----------
if ! id ssc >/dev/null 2>&1; then
  NOLOGIN="$(command -v nologin || echo /usr/sbin/nologin)"
  useradd --system --home-dir "$DADOS" --no-create-home --shell "$NOLOGIN" ssc
fi
mkdir -p "$DADOS"
chown -R ssc: "$DADOS"
chmod 700 "$DADOS"
find "$DADOS" -type f -exec chmod 600 {} + 2>/dev/null || true

NODE_BIN="$PREFIXO/node/bin/node"
SERVIDOR="$PREFIXO/app/server/index.js"

# ---------- 6. serviço ----------
if [ "$TEM_SYSTEMD" = 1 ]; then
  cat > /etc/systemd/system/ssc.service <<UNIT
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
UNIT
  systemctl daemon-reload
  systemctl enable --now ssc >/dev/null 2>&1
  ok "serviço 'ssc' ativo (inicia junto com o computador)"
else
  # sem systemd (ex.: contêiner): inicia em segundo plano agora (arquivos criados só para o serviço)
  umask 077
  if command -v runuser >/dev/null 2>&1; then
    runuser -u ssc -- env PORT="$PORTA" SSC_DATA_DIR="$DADOS" SSC_HTTPS=auto SSC_PORTA_HTTPS="$PORTA_HTTPS" nohup "$NODE_BIN" --disable-warning=ExperimentalWarning "$SERVIDOR" >>"$DADOS/servidor.log" 2>&1 &
  elif command -v su >/dev/null 2>&1; then
    su -s /bin/sh ssc -c "PORT='$PORTA' SSC_DATA_DIR='$DADOS' SSC_HTTPS=auto SSC_PORTA_HTTPS='$PORTA_HTTPS' nohup '$NODE_BIN' --disable-warning=ExperimentalWarning '$SERVIDOR' >>'$DADOS/servidor.log' 2>&1 &"
  else
    erro "sem systemd e sem 'runuser'/'su' para iniciar o serviço: instale o pacote util-linux e rode de novo."
  fi
  msg "Este sistema não usa systemd: o SSC foi iniciado agora, mas não vai iniciar sozinho no próximo boot."
fi

# ---------- 7. firewall ----------
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow "$PORTA/tcp" comment 'SSC' >/dev/null && ufw allow "$PORTA_HTTPS/tcp" comment 'SSC HTTPS' >/dev/null     && ok "portas $PORTA e $PORTA_HTTPS liberadas no firewall (ufw)"
elif command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
  firewall-cmd --permanent --add-port="$PORTA/tcp" --add-port="$PORTA_HTTPS/tcp" >/dev/null && firewall-cmd --reload >/dev/null     && ok "portas $PORTA e $PORTA_HTTPS liberadas no firewall (firewalld)"
fi

# ---------- 7b. desinstalador ----------
cat > "$PREFIXO/desinstalar.sh" <<DESINST
#!/bin/sh
# SSC - desinstalador. Uso: sudo sh $PREFIXO/desinstalar.sh   (os dados em $DADOS são mantidos;
# para apagá-los também: sudo sh $PREFIXO/desinstalar.sh --apagar-dados)
[ "\$(id -u)" -eq 0 ] || { echo "Rode como administrador: sudo sh \$0" >&2; exit 1; }
if command -v systemctl >/dev/null 2>&1; then
  systemctl disable --now ssc 2>/dev/null || true
  rm -f /etc/systemd/system/ssc.service
  systemctl daemon-reload 2>/dev/null || true
fi
pkill -u ssc -f "$SERVIDOR" 2>/dev/null || true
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
DESINST
chmod 700 "$PREFIXO/desinstalar.sh"

# ---------- 8. confere se está no ar ----------
for _ in $(seq 1 30); do
  if "$NODE_BIN" -e "fetch('http://127.0.0.1:$PORTA/api/config').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" 2>/dev/null; then NO_AR=1; break; fi
  sleep 1
done
[ "${NO_AR:-0}" = 1 ] || erro "o SSC não respondeu na porta $PORTA. Veja: journalctl -u ssc -n 50 (ou $DADOS/servidor.log)"

IP="$(hostname -I 2>/dev/null | awk '{print $1}')" || IP=""
IP="${IP:-IP-DESTE-COMPUTADOR}"
SENHA_INICIAL=""
if [ -f "$DADOS/PRIMEIRO-ACESSO.txt" ]; then
  SENHA_INICIAL="$(sed -n 's/^Senha inicial: *//p' "$DADOS/PRIMEIRO-ACESSO.txt" | tr -d '
' | head -n1)"
fi
echo
ok "SSC $VERSAO no ar!"
echo
if [ -n "$SENHA_INICIAL" ]; then
  printf '   [1;33m┌──────────────── PRIMEIRO ACESSO DO ADMINISTRADOR ────────────────┐[0m
'
  printf '   [1;33m│[0m  Usuário: [1madmin[0m
'
  printf '   [1;33m│[0m  Senha:   [1m%s[0m
' "$SENHA_INICIAL"
  printf '   [1;33m│[0m  Anote. No primeiro login o sistema pede uma senha nova.
'
  printf '   [1;33m│[0m  Também em %s/PRIMEIRO-ACESSO.txt (apagado após a troca).
' "$DADOS"
  printf '   [1;33m└──────────────────────────────────────────────────────────────────┘[0m
'
else
  echo "   Administrador: use a senha que já foi definida (os dados foram mantidos)."
fi
echo
echo "   Painel:  http://$IP:$PORTA/painel"
echo "   TV:      http://$IP:$PORTA/tv"
echo "   Totem:   http://$IP:$PORTA/totem"
echo "   Seguro (HTTPS) e app instalável: https://$IP:$PORTA_HTTPS/painel"
echo "            cada aparelho confia uma vez no certificado da clínica: http://$IP:$PORTA/certificado"
echo
echo "   Dados:   $DADOS   (backup automático diário em $DADOS/backups; copie para fora deste computador)"
echo "   Licença: uso sujeito aos Termos de Licença ($PREFIXO/app/TERMOS-DE-LICENCA.md)"
[ "$TEM_SYSTEMD" = 1 ] && echo "   Serviço: sudo systemctl status ssc  |  logs: journalctl -u ssc -f"
echo "   Atualizar: rode o instalador da versão nova (os dados são mantidos)."
echo "   Remover:   sudo sh $PREFIXO/desinstalar.sh"
echo
