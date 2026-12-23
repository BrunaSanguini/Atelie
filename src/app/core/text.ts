/** Sem acento e em minúsculas, para comparar textos */
export function fold(text: unknown): string {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/×/g, 'x')
    .trim();
}

/** Lê número com vírgula ou ponto. Nunca devolve negativo nem NaN */
export function toNumber(value: unknown): number {
  return Math.max(0, parseFloat(String(value ?? '').replace(',', '.')) || 0);
}

export function br(value: number, digits = 1): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: digits });
}

export function money(value: number): string {
  return (
    'R$ ' + value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  );
}

/** "1 projeto", "3 projetos" */
export function count(n: number, one: string, many: string): string {
  return `${br(n, 2)} ${n === 1 ? one : many}`;
}

export function newId(): string {
  return crypto.randomUUID();
}

export function splitOptions(text: string): string[] {
  return text
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}
