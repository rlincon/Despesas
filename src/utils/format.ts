const MONTHS_PT_LONG = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const MONTHS_PT_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

export function formatBRL(value: number, options?: { compact?: boolean; signed?: boolean }): string {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : options?.signed && safe > 0 ? '+' : '';

  if (options?.compact) {
    if (abs >= 1_000_000) {
      return `${sign}R$ ${(abs / 1_000_000).toFixed(1).replace('.', ',')}M`;
    }
    if (abs >= 1_000) {
      return `${sign}R$ ${(abs / 1_000).toFixed(1).replace('.', ',')} mil`;
    }
  }

  const formatted = abs.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return `${sign}R$ ${formatted}`;
}

export function getMonthKeyFromDate(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function getTodayISO(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseMonthKey(monthKey: string): { year: number; month: number } {
  const [y, m] = monthKey.split('-').map(Number);
  return { year: y, month: m };
}

export function addMonthsToMonthKey(monthKey: string, delta: number): string {
  const { year, month } = parseMonthKey(monthKey);
  const total = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12 + 12) % 12 + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function buildClampedDate(monthKey: string, day: number): string {
  const { year, month } = parseMonthKey(monthKey);
  const maxDay = daysInMonth(year, month);
  const clamped = Math.max(1, Math.min(day, maxDay));
  return `${year}-${String(month).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
}

export function addMonthsToDate(dateStr: string, deltaMonths: number): string {
  const day = Number(dateStr.slice(8, 10));
  const targetMonthKey = addMonthsToMonthKey(getMonthKeyFromDate(dateStr), deltaMonths);
  return buildClampedDate(targetMonthKey, day);
}

export function formatMonthLong(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey);
  return `${MONTHS_PT_LONG[month - 1]} ${year}`;
}

export function formatMonthShort(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey);
  return `${MONTHS_PT_SHORT[month - 1]}/${String(year).slice(2)}`;
}

export function formatShortDate(dateStr: string): string {
  const [, m, d] = dateStr.split('-').map(Number);
  if (!m || !d) return dateStr;
  return `${String(d).padStart(2, '0')} ${MONTHS_PT_SHORT[m - 1]}`;
}

export function formatFullDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

export function daysBetweenISO(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function splitIntoInstallments(totalAmount: number, count: number): number[] {
  if (count <= 1) return [roundCents(totalAmount)];
  const totalCents = Math.round(totalAmount * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;
  const parts: number[] = [];
  for (let i = 0; i < count; i++) {
    // Put rounding remainder cents on the first installment(s)
    const cents = baseCents + (i < remainder ? 1 : 0);
    parts.push(cents / 100);
  }
  return parts;
}
