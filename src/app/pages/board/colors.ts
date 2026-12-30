export interface Hsv {
  h: number;
  s: number;
  v: number;
}
type Rgb = [number, number, number];
export type ColorFormat = 'hex' | 'rgb' | 'hsl';

export function toRgb(hex: string): Rgb {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}
export function fromRgb(rgb: number[]): string {
  return (
    '#' +
    rgb
      .map((c) => Math.min(255, Math.max(0, Math.round(c))).toString(16))
      .map((c) => c.padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function toHsv(hex: string): Hsv {
  const [r, g, b] = toRgb(hex).map((c) => c / 255);
  const v = Math.max(r, g, b);
  const d = v - Math.min(r, g, b);
  let h = 0;
  if (d) h = v === r ? (g - b) / d : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: v ? d / v : 0, v };
}
export function fromHsv({ h, s, v }: Hsv): string {
  const part = (n: number) => {
    const k = (n + h / 60) % 6;
    return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return fromRgb([part(5), part(3), part(1)]);
}

/** Matiz em graus, saturação e luz em porcentagem */
export function toHsl(hex: string): Rgb {
  const { h, s, v } = toHsv(hex);
  const l = v * (1 - s / 2);
  const sl = l && l < 1 ? (v - l) / Math.min(l, 1 - l) : 0;
  return [Math.round(h) % 360, Math.round(sl * 100), Math.round(l * 100)];
}
export function fromHsl([h, s, l]: number[]): string {
  const [sl, light] = [Math.min(100, s) / 100, Math.min(100, l) / 100];
  const v = light + sl * Math.min(light, 1 - light);
  return fromHsv({ h: h % 360, s: v ? 2 * (1 - light / v) : 0, v });
}

/** O código como aparece no cartão */
export function colorCode(hex: string, format: ColorFormat): string {
  if (format === 'rgb') return toRgb(hex).join(', ');
  if (format === 'hsl') {
    const [h, s, l] = toHsl(hex);
    return `${h}°, ${s}%, ${l}%`;
  }
  return hex.toUpperCase();
}

/** Entende #9A7342, 9a7342, #abc, 154, 115, 66, rgb(…) e hsl(…). Três números soltos são RGB */
export function parseColor(text: string, format: ColorFormat = 'hex'): string | null {
  const code = text.trim().toLowerCase();
  const hex = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/.exec(code)?.[1];
  if (hex) return `#${hex.length === 3 ? hex.replace(/./g, '$&$&') : hex}`.toUpperCase();
  const numbers = code.match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
  if (numbers.length !== 3 || !/^(rgb|hsl)?[\s\d.,()%°]+$/.test(code)) return null;
  const hsl = code.startsWith('hsl') || /[%°]/.test(code) || (format === 'hsl' && code[0] !== 'r');
  if (hsl) return fromHsl(numbers);
  return numbers.every((n) => n <= 255) ? fromRgb(numbers) : null;
}

/** Se a letra em cima desta cor deve ser escura */
export function isLightColor(hex: string): boolean {
  const [r, g, b] = linear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2;
}
function linear(hex: string): Rgb {
  return toRgb(hex)
    .map((c) => c / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as Rgb;
}

const NAMES: [string, string][] = [
  ['Branco', '#FFFFFF'],
  ['Marfim', '#F5EFDC'],
  ['Cru', '#E6DCC8'],
  ['Bege', '#D2BC98'],
  ['Areia', '#C8AD7F'],
  ['Camelo', '#B08850'],
  ['Caramelo', '#9A7342'],
  ['Castanho', '#7A5230'],
  ['Marrom', '#5C3A21'],
  ['Café', '#3B2416'],
  ['Cinza-claro', '#D0D0D0'],
  ['Cinza', '#909090'],
  ['Chumbo', '#555555'],
  ['Grafite', '#2F2F2F'],
  ['Preto', '#000000'],
  ['Vermelho', '#D21F26'],
  ['Carmim', '#A3132B'],
  ['Vinho', '#661A2B'],
  ['Tijolo', '#A8452F'],
  ['Terracota', '#C96F4F'],
  ['Coral', '#FF7F61'],
  ['Salmão', '#F7A58C'],
  ['Pêssego', '#FFD0AE'],
  ['Laranja', '#F57C14'],
  ['Mostarda', '#CF962A'],
  ['Amarelo', '#FFD91A'],
  ['Amarelo-claro', '#FFF09A'],
  ['Limão', '#C5E03A'],
  ['Verde-claro', '#A6D99A'],
  ['Verde', '#2E9E46'],
  ['Verde-bandeira', '#1E6B34'],
  ['Verde-musgo', '#5B6236'],
  ['Oliva', '#85863A'],
  ['Sálvia', '#A3B18F'],
  ['Menta', '#B5EAD2'],
  ['Turquesa', '#2CC2BA'],
  ['Petróleo', '#175C67'],
  ['Azul-água', '#9CC3C5'],
  ['Azul-claro', '#A4CDF0'],
  ['Azul-céu', '#5AACE6'],
  ['Azul', '#2166CF'],
  ['Azul-royal', '#2A3FBF'],
  ['Azul-marinho', '#172447'],
  ['Jeans', '#53718F'],
  ['Lavanda', '#BDB5E8'],
  ['Lilás', '#C8A2D6'],
  ['Roxo', '#743A9C'],
  ['Berinjela', '#3F1F45'],
  ['Ameixa', '#7E3A66'],
  ['Magenta', '#CE1F86'],
  ['Pink', '#F0468E'],
  ['Rosa', '#F29BBB'],
  ['Rosa-claro', '#F9D3DE'],
  ['Rosa-antigo', '#BE8488'],
];
/** Oklab: a distância entre duas cores aqui se parece com a diferença que o olho vê */
function lab(hex: string): Rgb {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
const NAMED = NAMES.map(([name, hex]) => ({ name, at: lab(hex) }));

/** Nome da cor conhecida mais parecida, usado como primeira legenda */
export function colorName(hex: string): string {
  const at = lab(hex);
  const far = (x: { at: Rgb }) => Math.hypot(...x.at.map((n, i) => n - at[i]));
  return NAMED.reduce((best, x) => (far(x) < far(best) ? x : best)).name;
}
