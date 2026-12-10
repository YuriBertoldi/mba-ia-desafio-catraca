import { describe, expect, it } from 'vitest';
import {
  formatDateTime,
  formatIsoSaoPaulo,
  formatMoney,
  parseDateTimeLocal,
  parseMoneyToCents,
  toDateTimeLocal,
} from '../src/lib/format.js';
import { escapeHtml, html, raw } from '../src/lib/html.js';
import { newId, newTicketCode } from '../src/lib/ids.js';
import { hashPassword, verifyPassword } from '../src/lib/password.js';

describe('format', () => {
  it('formata centavos em reais', () => {
    expect(formatMoney(35000)).toBe('R$ 350,00');
    expect(formatMoney(0)).toBe('R$ 0,00');
    expect(formatMoney(123456789)).toBe('R$ 1.234.567,89');
  });

  it.each([
    ['100', 10000],
    ['100,00', 10000],
    ['150,5', 15050],
    ['100.50', 10050],
    ['1.234,56', 123456],
    ['1.000', 100000],
    ['R$ 20,00', 2000],
  ])('converte %s em %i centavos', (input, cents) => {
    expect(parseMoneyToCents(input)).toBe(cents);
  });

  it.each(['', 'abc', '10,999', '-5', '1,2,3'])('rejeita preço %s', (input) => {
    expect(parseMoneyToCents(input)).toBeNull();
  });

  it('interpreta datetime-local em UTC-03:00 e formata de volta', () => {
    const date = parseDateTimeLocal('2026-12-05T21:00')!;
    expect(date.toISOString()).toBe('2026-12-06T00:00:00.000Z');
    expect(formatIsoSaoPaulo(date)).toBe('2026-12-05T21:00:00-03:00');
    expect(formatDateTime(date)).toBe('05/12/2026 21:00');
    expect(toDateTimeLocal(date)).toBe('2026-12-05T21:00');
  });

  it.each(['2026-02-30T10:00', '2026-12-05', 'amanhã', '2026-12-05T25:00'])('rejeita data %s', (input) => {
    expect(parseDateTimeLocal(input)).toBeNull();
  });
});

describe('html', () => {
  it('escapa interpolações e preserva SafeHtml', () => {
    const name = '<script>alert("x")</script>';
    expect(String(html`<p>${name}</p>`)).toBe(`<p>${escapeHtml(name)}</p>`);
    expect(String(html`<p>${raw('<b>ok</b>')}</p>`)).toBe('<p><b>ok</b></p>');
    expect(String(html`<ul>${['a', 'b'].map((x) => html`<li>${x}</li>`)}</ul>`)).toBe('<ul><li>a</li><li>b</li></ul>');
  });
});

describe('ids', () => {
  it('gera ids com prefixo e códigos de 8 caracteres sem ambíguos', () => {
    expect(newId('evt')).toMatch(/^evt_[a-z2-7]{12}$/);
    const codes = new Set(Array.from({ length: 500 }, newTicketCode));
    expect(codes.size).toBe(500);
    for (const code of codes) expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
  });
});

describe('password', () => {
  it('confere a senha certa e rejeita a errada', async () => {
    const stored = await hashPassword('catraca123');
    expect(stored).toMatch(/^scrypt\$/);
    expect(await verifyPassword('catraca123', stored)).toBe(true);
    expect(await verifyPassword('outra-senha', stored)).toBe(false);
  });
});
