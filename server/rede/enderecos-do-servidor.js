/** @import { EnderecosDoServidor } from '../tipos' */
const dgram = require('node:dgram');
const os = require('node:os');

/** @returns {{ interfaceDeRede: string, ip: string }[]} IPv4 externos */
function listarIpsDaMaquina() {
  try {
    return Object.entries(os.networkInterfaces()).flatMap(([interfaceDeRede, enderecos]) => (enderecos ?? [])
      .filter(({ family, internal }) => family === 'IPv4' && !internal).map(({ address }) => ({ interfaceDeRede, ip: address })));
  } catch {
    // serviço sem permissão para listar a rede (ex.: systemd sem AF_NETLINK)
    return [];
  }
}

/** @returns {EnderecosDoServidor} tudo que o certificado HTTPS precisa cobrir */
function listarEnderecosDoServidor() {
  const nome = os.hostname().toLowerCase();
  const ips = ['127.0.0.1', ...listarIpsDaMaquina().map(({ ip }) => ip)];
  return { ips: [...new Set(ips)], nomes: [...new Set(['localhost', nome, `${nome}.local`])] };
}

/** O connect de UDP só consulta a tabela de rotas: nenhum pacote é enviado. @returns {Promise<string | null>} */
function descobrirIpDaRota() {
  return new Promise((resolver) => {
    const soquete = dgram.createSocket('udp4');
    soquete.once('error', () => {
      soquete.close();
      resolver(null);
    });
    soquete.connect(9, '198.51.100.1', () => {
      const { address } = soquete.address();
      soquete.close();
      resolver(address);
    });
  });
}

module.exports = { descobrirIpDaRota, listarEnderecosDoServidor, listarIpsDaMaquina };
