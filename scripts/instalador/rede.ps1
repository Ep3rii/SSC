# SSC - IP fixo do computador servidor (Windows PowerShell 5.1).
#   -Acao Info -Saida arq.ini        descreve a rede principal (tela "Rede" do instalador)
#   -Acao Fixar -IpEsperado x.x.x.x  mantém o IP atual como fixo; desfaz sozinho se a rede não voltar
#   -Acao Automatico [-Interativo]   volta ao IP automático, só se foi o SSC que fixou e nada mudou depois
#   -Acao Porta -Porta N [-Evitar M] [-PastaDoSsc C:\SSC] -Saida arq.ini
#                                    a porta está livre? se não, quem a usa e a próxima livre (só leitura)
# Saída: 0 = certo, 1 = falhou, 2 = não se aplica, 3 = falhou e foi desfeito.
param(
  [Parameter(Mandatory = $true)][ValidateSet('Info', 'Fixar', 'Automatico', 'Porta')][string]$Acao,
  [string]$Saida,
  [string]$IpEsperado,
  [string]$Estado,
  [int]$Tentativas = 20,
  [int]$Porta,
  [int]$Evitar,
  [string]$PastaDoSsc,
  [switch]$Interativo
)
$ErrorActionPreference = 'Stop'
# no Windows PowerShell 5.1, $PSScriptRoot ainda está vazio nos valores padrão do param(): calcula aqui
if (-not $Estado) { $Estado = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'dados\rede.json' }

function Ler-Registro([string]$Guid) {
  Get-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces\$Guid" -ErrorAction SilentlyContinue
}

# Uma rota padrão vira a descrição da rede; adaptador com problema (comum em virtuais) é só ignorado
function Descrever-Rota($Rota) {
  if ($Rota.NextHop -eq '0.0.0.0') { return }
  $placa = Get-NetAdapter -InterfaceIndex $Rota.ifIndex -ErrorAction SilentlyContinue
  if (-not $placa -or $placa.Status -ne 'Up') { return }
  $ip = Get-NetIPAddress -InterfaceIndex $Rota.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.AddressState -eq 'Preferred' -and $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1
  if (-not $ip) { return }
  $interface = Get-NetIPInterface -InterfaceIndex $Rota.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue
  [pscustomobject]@{
    Indice = $Rota.ifIndex; Guid = $placa.InterfaceGuid; Nome = $placa.Name
    Ip = $ip.IPAddress; Prefixo = [int]$ip.PrefixLength; Gateway = $Rota.NextHop
    Dhcp = ("$($interface.Dhcp)" -eq 'Enabled'); Virtual = (-not $placa.HardwareInterface)
    SemFio = ("$($placa.PhysicalMediaType)" -match '802\.11|Wireless')
    Metrica = [int]$Rota.RouteMetric + [int]$interface.InterfaceMetric
  }
}

# Adaptador com saída para o roteador; placas físicas antes das virtuais (VPN, WSL, máquinas virtuais)
function Obter-RedePeloWindows {
  $lista = foreach ($rota in @(Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue)) {
    try { Descrever-Rota $rota } catch { Write-Verbose "Adaptador ignorado: $($_.Exception.Message)" }
  }
  $lista | Sort-Object Virtual, Metrica | Select-Object -First 1
}

# Plano B sem os comandos de rede do Windows (dependem do WMI, que às vezes está lento ou corrompido)
function Obter-RedePeloDotNet {
  $lista = foreach ($placa in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
    if ("$($placa.OperationalStatus)" -ne 'Up' -or "$($placa.NetworkInterfaceType)" -eq 'Loopback') { continue }
    $propriedades = $placa.GetIPProperties()
    $gateway = $propriedades.GatewayAddresses |
      Where-Object { "$($_.Address.AddressFamily)" -eq 'InterNetwork' -and "$($_.Address)" -ne '0.0.0.0' } | Select-Object -First 1
    $ip = $propriedades.UnicastAddresses |
      Where-Object { "$($_.Address.AddressFamily)" -eq 'InterNetwork' -and "$($_.Address)" -notlike '169.254.*' } | Select-Object -First 1
    if (-not $gateway -or -not $ip) { continue }
    $ipv4 = $propriedades.GetIPv4Properties()
    [pscustomobject]@{
      Indice = $ipv4.Index; Guid = $placa.Id; Nome = $placa.Name
      Ip = "$($ip.Address)"; Prefixo = [int]$ip.PrefixLength; Gateway = "$($gateway.Address)"
      Dhcp = [bool]$ipv4.IsDhcpEnabled
      Virtual = ($placa.Description -match 'Hyper-V|Virtual|VMware|VirtualBox|TAP-|WSL|vEthernet|VPN|WireGuard|Tailscale|ZeroTier')
      SemFio = ("$($placa.NetworkInterfaceType)" -eq 'Wireless80211'); Metrica = 0
    }
  }
  $lista | Sort-Object Virtual | Select-Object -First 1
}

function Obter-Rede {
  $rede = $null
  try { $rede = Obter-RedePeloWindows } catch { Write-Verbose "Comandos de rede falharam: $($_.Exception.Message)" }
  if ($rede) { return $rede }
  Obter-RedePeloDotNet
}

function Obter-Mascara([int]$Prefixo) {
  $bits = ('1' * $Prefixo).PadRight(32, '0')
  (0..3 | ForEach-Object { [Convert]::ToInt32($bits.Substring($_ * 8, 8), 2) }) -join '.'
}

function Invocar-Netsh {
  $texto = & netsh interface ipv4 @args
  if ($LASTEXITCODE -ne 0) { throw "netsh: $texto" }
}

# O roteador respondeu ao ARP? (o ping pode estar bloqueado, o ARP não)
function Testar-Rede($Rede) {
  for ($i = 0; $i -lt $Tentativas; $i++) {
    $ip = Get-NetIPAddress -InterfaceIndex $Rede.Indice -AddressFamily IPv4 -ErrorAction SilentlyContinue |
      Where-Object { $_.IPAddress -eq $Rede.Ip -and $_.AddressState -eq 'Preferred' }
    if ($ip) {
      Test-Connection -ComputerName $Rede.Gateway -Count 1 -Quiet -ErrorAction SilentlyContinue | Out-Null
      $vizinho = Get-NetNeighbor -InterfaceIndex $Rede.Indice -IPAddress $Rede.Gateway -ErrorAction SilentlyContinue |
        Where-Object { "$($_.State)" -in 'Reachable', 'Stale', 'Delay', 'Probe', 'Permanent' }
      if ($vizinho) { return $true }
    }
    Start-Sleep -Seconds 1
  }
  return $false
}

function Voltar-Automatico($Indice, $DnsManual) {
  Invocar-Netsh set address "name=$Indice" source=dhcp
  if (-not $DnsManual) { Invocar-Netsh set dnsservers "name=$Indice" source=dhcp }
}

function Fixar-Ip {
  $rede = Obter-Rede
  if (-not $rede -or -not $rede.Dhcp -or $rede.Virtual) { return 2, 'A rede atual não permite fixar o IP, ou ele já é fixo.' }
  if ($IpEsperado -and $rede.Ip -ne $IpEsperado) { return 2, "O IP mudou durante a instalação ($IpEsperado para $($rede.Ip))." }
  $dnsManual = [bool](Ler-Registro $rede.Guid).NameServer
  $dns = @((Get-DnsClientServerAddress -InterfaceIndex $rede.Indice -AddressFamily IPv4).ServerAddresses | Where-Object { $_ })
  if (-not $dns.Count) { $dns = @($rede.Gateway) }
  # grava antes de mexer: se algo interromper, ainda dá para voltar atrás
  [pscustomobject]@{ guid = $rede.Guid; ip = $rede.Ip; dnsManual = $dnsManual } | ConvertTo-Json | Set-Content -LiteralPath $Estado -Encoding UTF8
  try {
    Invocar-Netsh set address "name=$($rede.Indice)" source=static "address=$($rede.Ip)" "mask=$(Obter-Mascara $rede.Prefixo)" "gateway=$($rede.Gateway)"
    if (-not $dnsManual) {
      Invocar-Netsh set dnsservers "name=$($rede.Indice)" source=static "address=$($dns[0])" register=primary validate=no
      for ($i = 1; $i -lt $dns.Count; $i++) { Invocar-Netsh add dnsservers "name=$($rede.Indice)" "address=$($dns[$i])" "index=$($i + 1)" validate=no }
    }
    if (-not (Testar-Rede $rede)) { throw 'o roteador não respondeu depois da mudança' }
    return 0, "IP $($rede.Ip) fixado em $($rede.Nome)."
  } catch {
    $motivo = $_.Exception.Message
    # se a mudança nem chegou a acontecer, não há o que desfazer
    if ((Ler-Registro $rede.Guid).EnableDHCP -ne 1) {
      try { Voltar-Automatico $rede.Indice $dnsManual } catch { return 1, "Falha ao fixar ($motivo) e ao desfazer ($($_.Exception.Message))." }
    }
    Remove-Item -LiteralPath $Estado -Force
    return 3, "Não foi possível fixar o IP ($motivo). O IP automático foi mantido."
  }
}

function Soltar-Ip {
  if (-not (Test-Path -LiteralPath $Estado)) { return 2, 'O SSC não fixou o IP deste computador. Nada foi alterado.' }
  $salvo = Get-Content -LiteralPath $Estado -Raw -Encoding UTF8 | ConvertFrom-Json
  $placa = Get-NetAdapter -IncludeHidden -ErrorAction SilentlyContinue | Where-Object { $_.InterfaceGuid -eq $salvo.guid } | Select-Object -First 1
  if (-not $placa) { return 1, 'A placa de rede usada na instalação não foi encontrada. Nada foi alterado.' }
  $registro = Ler-Registro $salvo.guid
  if ($registro.EnableDHCP -eq 1 -or @($registro.IPAddress) -notcontains $salvo.ip) {
    Remove-Item -LiteralPath $Estado -Force
    return 2, 'A rede já foi alterada depois da instalação do SSC. Nada foi alterado.'
  }
  Voltar-Automatico $placa.ifIndex $salvo.dnsManual
  Remove-Item -LiteralPath $Estado -Force
  return 0, 'O computador voltou a receber o IP automaticamente do roteador.'
}

# Quem escuta na porta: nada ($null), o próprio SSC (versão anterior, que o instalador vai parar) ou outro programa.
function Dono-Da-Porta([int]$Numero) {
  $ouvindo = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object { $_.Port -eq $Numero }
  if (-not $ouvindo) { return $null }
  try {
    $conexao = Get-NetTCPConnection -LocalPort $Numero -State Listen -ErrorAction Stop | Select-Object -First 1
    $processo = Get-Process -Id $conexao.OwningProcess -ErrorAction Stop
    if ($PastaDoSsc -and $processo.Path -and $processo.Path.StartsWith($PastaDoSsc, [StringComparison]::OrdinalIgnoreCase)) { return $null }
    return $processo.ProcessName
  } catch {
    return 'outro programa'
  }
}

function Descrever-Porta {
  $dono = if ($Porta -eq $Evitar) { 'a outra porta do SSC' } else { Dono-Da-Porta $Porta }
  $linhas = @('[Porta]', "Livre=$([int](-not $dono))")
  if ($dono) {
    $sugestao = $Porta + 1
    while ($sugestao -le 65535 -and ($sugestao -eq $Evitar -or (Dono-Da-Porta $sugestao))) { $sugestao++ }
    $linhas += "Processo=$dono", "Sugestao=$sugestao"
  }
  Set-Content -LiteralPath $Saida -Value $linhas -Encoding Unicode
}

if ($Interativo) {
  $eu = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
  if (-not $eu.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    try {
      Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Acao $Acao -Interativo"
    } catch { exit 1 } # pedido de administrador recusado
    exit 0
  }
  Add-Type -AssemblyName System.Windows.Forms
  $pergunta = "Voltar este computador ao IP automático?`n`nUse se a clínica trocou de roteador ou de operadora. O endereço do SSC pode mudar: confira os atalhos da TV, do totem e dos outros computadores."
  if ([System.Windows.Forms.MessageBox]::Show($pergunta, 'SSC', 'YesNo', 'Question') -ne 'Yes') { exit 0 }
}

try {
  if ($Acao -eq 'Porta') {
    Descrever-Porta
    exit 0
  }
  if ($Acao -eq 'Info') {
    $linhas = @('[Rede]')
    try {
      $r = Obter-Rede
      if ($r) {
        $linhas += "Nome=$($r.Nome)", "Ip=$($r.Ip)", "Gateway=$($r.Gateway)", "Dhcp=$([int]$r.Dhcp)", "Virtual=$([int]$r.Virtual)", "SemFio=$([int]$r.SemFio)"
      }
    } catch {
      # a tela do instalador mostra o motivo, em vez de só "nenhuma rede"
      $linhas += "Erro=$($_.Exception.Message -replace '\s+', ' ')"
    }
    Set-Content -LiteralPath $Saida -Value $linhas -Encoding Unicode
    exit 0
  }
  $codigo, $mensagem = if ($Acao -eq 'Fixar') { Fixar-Ip } else { Soltar-Ip }
} catch {
  $codigo = 1; $mensagem = "Falha: $($_.Exception.Message)"
}
if ($Interativo) { [System.Windows.Forms.MessageBox]::Show($mensagem, 'SSC') | Out-Null } else { Write-Output $mensagem }
exit $codigo
