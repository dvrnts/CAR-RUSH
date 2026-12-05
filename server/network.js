import os from 'node:os';

// Endereços IPv4 da máquina na rede local, do mais provável para o menos provável.
// Usado para mostrar no Display o endereço que o celular deve abrir.
export function listLanAddresses(interfaces = os.networkInterfaces()) {
  const found = [];
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      const isIpv4 = entry.family === 'IPv4' || entry.family === 4;
      if (!isIpv4 || entry.internal) continue;
      if (entry.address.startsWith('169.254.')) continue; // endereço de falha de DHCP, inútil
      found.push(entry.address);
    }
  }
  const rank = (address) => {
    if (address.startsWith('192.168.')) return 0;
    if (address.startsWith('10.')) return 1;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(address)) return 2;
    return 3;
  };
  return [...new Set(found)].sort((a, b) => rank(a) - rank(b));
}
