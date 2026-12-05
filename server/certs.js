// Certificado HTTPS local (autoassinado).
//
// Navegadores só liberam os sensores de movimento em "contexto seguro". Em outro aparelho,
// um endereço como http://192.168.0.10:5173 NÃO é seguro, então o celular precisa abrir
// https://192.168.0.10:5173. Como não há autoridade para um IP de casa, geramos um certificado
// próprio; o celular mostra um aviso na primeira vez e o usuário aceita.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { listLanAddresses } from './network.js';

export const CERT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'certs');

// Devolve { key, cert } se os arquivos existirem; senão null (o servidor roda em HTTP).
export function loadCertificate(dir = CERT_DIR) {
  try {
    return {
      key: fs.readFileSync(path.join(dir, 'key.pem')),
      cert: fs.readFileSync(path.join(dir, 'cert.pem')),
    };
  } catch {
    return null;
  }
}

// Procura o OpenSSL no PATH e nos lugares onde o Git for Windows costuma instalá-lo.
export function findOpenSsl() {
  const candidates = [
    'openssl',
    'C:\\Program Files\\Git\\usr\\bin\\openssl.exe',
    'C:\\Program Files (x86)\\Git\\usr\\bin\\openssl.exe',
  ];
  for (const command of candidates) {
    const probe = spawnSync(command, ['version'], { encoding: 'utf8' });
    if (probe.status === 0) return command;
  }
  return null;
}

// Gera key.pem e cert.pem com os endereços atuais da máquina. Devolve { ok, message }.
export function generateCertificate({ dir = CERT_DIR, addresses = listLanAddresses() } = {}) {
  const openssl = findOpenSsl();
  if (!openssl) {
    return {
      ok: false,
      message: 'OpenSSL não encontrado. Instale o Git for Windows (inclui o OpenSSL) ou use o mkcert e coloque key.pem e cert.pem em server/certs/.',
    };
  }
  fs.mkdirSync(dir, { recursive: true });
  const names = ['DNS:localhost', 'IP:127.0.0.1', ...addresses.map((address) => `IP:${address}`)];
  const result = spawnSync(openssl, [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', path.join(dir, 'key.pem'),
    '-out', path.join(dir, 'cert.pem'),
    '-days', '825',
    '-subj', '/CN=CARRUSH local',
    '-addext', `subjectAltName=${names.join(',')}`,
  ], { encoding: 'utf8' });
  if (result.status !== 0) {
    return { ok: false, message: `O OpenSSL falhou: ${(result.stderr || result.error?.message || '').trim()}` };
  }
  return { ok: true, message: `Certificado criado em ${dir} para: ${names.join(', ')}` };
}
