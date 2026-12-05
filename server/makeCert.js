// Uso: npm run cert
// Cria o certificado HTTPS local em server/certs/. Rode de novo se o IP do computador mudar.
import { generateCertificate } from './certs.js';

const result = generateCertificate();
console.log(result.message);
if (!result.ok) process.exit(1);
console.log('Reinicie o servidor (npm run dev) para usar HTTPS. No celular, aceite o aviso do navegador na primeira vez.');
