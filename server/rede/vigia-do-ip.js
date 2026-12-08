/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { AlertaDeIp } from '../tipos' */

const CHAVE_DO_IP_DE_REFERENCIA = 'ip_referencia';
const IP_PRIVADO = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const INTERFACE_VIRTUAL = /vpn|tailscale|wireguard|zerotier|\btun|\btap|^wg|docker|virtualbox|vmware|\(wsl|default switch/i;

/**
 * TV, totem e outros PCs usam o IP do servidor. A referência é o IP da primeira execução ou o último confirmado
 * pelo administrador; quando ele some da máquina, o painel avisa.
 */
class VigiaDoIp {
  /**
   * @param {{ configuracoes: RepositorioDeConfiguracoes, listarIps: () => { interfaceDeRede: string, ip: string }[],
   *   descobrirIpDaRota: () => Promise<string | null> }} dependencias
   */
  constructor({ configuracoes, listarIps, descobrirIpDaRota }) {
    this.configuracoes = configuracoes;
    this.listarIps = listarIps;
    this.descobrirIpDaRota = descobrirIpDaRota;
    /** @type {AlertaDeIp | null} */
    this.alerta = null;
  }

  /** @returns {Promise<AlertaDeIp | null>} só quando o alerta acabou de surgir ou mudou */
  async verificar() {
    const ipDaRota = await this.descobrirIpDaRota();
    const ips = this.listarIps();
    const referencia = this.configuracoes.lerValor(CHAVE_DO_IP_DE_REFERENCIA);
    if (referencia && ips.some(({ ip }) => ip === referencia)) {
      this.alerta = null;
      return null;
    }
    // VPN e redes virtuais não servem de referência; sem rede, espera a próxima verificação
    const atual = ips.find(({ ip, interfaceDeRede }) => ip === ipDaRota && IP_PRIVADO.test(ip) && !INTERFACE_VIRTUAL.test(interfaceDeRede))?.ip;
    if (!atual || this.alerta?.atual === atual) return null;
    if (!referencia) {
      this.configuracoes.salvarValor(CHAVE_DO_IP_DE_REFERENCIA, atual);
      return null;
    }
    this.alerta = { anterior: referencia, atual };
    return this.alerta;
  }

  /** O administrador já corrigiu os aparelhos. @returns {AlertaDeIp | null} o alerta resolvido */
  confirmarNovoIp() {
    const resolvido = this.alerta;
    if (resolvido) this.configuracoes.salvarValor(CHAVE_DO_IP_DE_REFERENCIA, resolvido.atual);
    this.alerta = null;
    return resolvido;
  }
}

module.exports = { VigiaDoIp };
