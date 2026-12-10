/** Fuso do produto: America/Sao_Paulo, sem horário de verão desde 2019 (UTC−03:00). */
export const TZ_OFFSET_MINUTES = -180;
const OFFSET_MS = TZ_OFFSET_MINUTES * 60_000;
const OFFSET_LABEL = '-03:00';

const pad = (n: number, size = 2) => String(n).padStart(size, '0');

/** 123456 → "R$ 1.234,56" */
export function formatMoney(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const reais = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${negative ? '-' : ''}R$ ${reais},${pad(abs % 100)}`;
}

/** Converte reais digitados ("100", "100,00", "100.50", "1.234,56", "R$ 10") em centavos. `null` se inválido. */
export function parseMoneyToCents(input: string): number | null {
  let value = input.replace(/R\$/i, '').replace(/\s/g, '');
  if (value === '') return null;
  if (value.includes(',')) {
    value = value.replace(/\./g, '').replace(',', '.');
  } else if (!/^\d+\.\d{1,2}$/.test(value)) {
    value = value.replace(/\./g, '');
  }
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return null;
  const reais = Number(match[1]);
  const centavos = Number((match[2] ?? '0').padEnd(2, '0'));
  const cents = reais * 100 + centavos;
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Instante → partes de calendário no fuso do produto. */
function localParts(date: Date) {
  const shifted = new Date(date.getTime() + OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
}

/** "05/12/2026 21:00" */
export function formatDateTime(date: Date): string {
  const p = localParts(date);
  return `${pad(p.day)}/${pad(p.month)}/${p.year} ${pad(p.hour)}:${pad(p.minute)}`;
}

/** "2026-12-05T21:00:00-03:00" */
export function formatIsoSaoPaulo(date: Date): string {
  const p = localParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}${OFFSET_LABEL}`;
}

/** Valor para `<input type="datetime-local">`: "2026-12-05T21:00" */
export function toDateTimeLocal(date: Date): string {
  const p = localParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** "2026-12-05T21:00" (fuso do produto) → Date. `null` se inválido. */
export function parseDateTimeLocal(input: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(input.trim());
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match.slice(1).map((v) => Number(v ?? 0)) as number[];
  const utc = Date.UTC(year!, month! - 1, day!, hour!, minute!, second ?? 0) - OFFSET_MS;
  const date = new Date(utc);
  const p = localParts(date);
  if (p.year !== year || p.month !== month || p.day !== day || p.hour !== hour || p.minute !== minute) return null;
  return date;
}
