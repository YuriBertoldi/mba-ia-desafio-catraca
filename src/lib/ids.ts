import { randomBytes, randomInt } from 'node:crypto';

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** `evt_k3j9…` — prefixo + 12 caracteres base32 aleatórios (60 bits). */
export function newId(prefix: 'usr' | 'evt' | 'tkt'): string {
  const bytes = randomBytes(12);
  let out = '';
  for (const byte of bytes) out += BASE32[byte % 32];
  return `${prefix}_${out}`;
}

/** Código de ingresso: 8 caracteres sem ambíguos (sem 0/O, 1/I). */
export function newTicketCode(): string {
  let out = '';
  for (let i = 0; i < 8; i++) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return out;
}
