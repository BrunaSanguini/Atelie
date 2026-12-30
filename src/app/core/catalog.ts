import type {
  CraftField,
  CraftId,
  CustomCraft,
  MaterialType,
  Status,
} from '../../../shared/models';

/** Artesanato pronto para a interface: os três iniciais e os criados */
export interface Craft {
  id: CraftId;
  name: string;
  color: string;
  /** Só nos criados */
  custom?: CustomCraft;
}

export const BASE_CRAFTS: readonly Craft[] = [
  { id: 'trico', name: 'Tricô', color: '#E3B7BE' },
  { id: 'croche', name: 'Crochê', color: '#E2C68A' },
  { id: 'ponto-cruz', name: 'Ponto cruz', color: '#BCD0A6' },
];

export const isYarn = (id: CraftId): boolean => id === 'trico' || id === 'croche';
export const isCross = (id: CraftId): boolean => id === 'ponto-cruz';
export const isBase = (id: CraftId): boolean => isYarn(id) || isCross(id);

export const STATUSES: readonly Status[] = ['Quero fazer', 'Fazendo', 'Concluído', 'Abandonado'];
export const STATUS_COLORS: Record<Status, string> = {
  'Quero fazer': '#8C8C8C',
  Fazendo: '#E2C68A',
  Concluído: '#BCD0A6',
  Abandonado: '#D08A6E',
};

/** Categoria → tipos de peça */
export const KINDS: Record<string, string[]> = {
  Roupa: ['Blusa', 'Cardigã', 'Colete', 'Vestido', 'Saia', 'Calça', 'Meia'],
  Acessório: ['Touca', 'Cachecol', 'Gola', 'Luva', 'Xale', 'Bolsa', 'Faixa de cabelo'],
  'Decoração para casa': [
    'Manta',
    'Almofada',
    'Tapete',
    'Cesto',
    'Porta-copo',
    'Quadro',
    'Bastidor',
  ],
  'Bicho de pelúcia': ['Animal', 'Boneco', 'Personagem', 'Chaveiro'],
  Papelaria: ['Marcador', 'Cartão'],
  Cozinha: ['Pano de prato', 'Descanso de panela'],
  Outro: ['Outro'],
};

export const WEIGHTS = [
  'Lace',
  'Fingering',
  'Sport',
  'DK',
  'Worsted',
  'Aran',
  'Bulky',
  'Super bulky',
];
export const NO_WEIGHT = 'Não se aplica';
export const CLOTHS = ['Etamine (Aida)', 'Linho', 'Tecido de trama regular'];
export const COUNTS = [
  '11 ct',
  '14 ct',
  '16 ct',
  '18 ct',
  '28 ct, sobre 2 fios',
  '32 ct, sobre 2 fios',
];

export interface DetailField {
  key: string;
  label: string;
  options?: string[];
  hint?: string;
  /** Tamanhos de agulha: aceita vários, separados por ";" */
  needles?: boolean;
}

const YARN_FIELDS: DetailField[] = [
  { key: 'yarn', label: 'Linha sugerida', hint: 'Ex.: lã merino' },
  { key: 'weight', label: 'Weight da linha', options: WEIGHTS },
  { key: 'gauge', label: 'Gauge em 10 cm', hint: 'Ex.: 22 pontos × 30 carreiras' },
  { key: 'needle', label: 'Tamanhos de agulha', hint: 'Ex.: 4 mm', needles: true },
  { key: 'meters', label: 'Metros necessários', hint: 'Ex.: 190' },
];
const CROSS_FIELDS: DetailField[] = [
  { key: 'cloth', label: 'Tecido', options: CLOTHS },
  { key: 'count', label: 'Contagem do tecido', options: COUNTS },
  { key: 'wide', label: 'Largura em pontos', hint: 'Ex.: 100' },
  { key: 'high', label: 'Altura em pontos', hint: 'Ex.: 140' },
];

/** Campos da receita que mudam de um artesanato para outro */
export function detailFields(craft: Craft): DetailField[] {
  if (isYarn(craft.id)) return YARN_FIELDS;
  if (isCross(craft.id)) return CROSS_FIELDS;
  return (craft.custom?.fields ?? []).map((f) => ({
    key: f.name,
    label: f.name + (f.type === 'Número' && f.extra ? ` (${f.extra})` : ''),
    options: fieldOptions(f) ?? undefined,
  }));
}

export function fieldOptions(field: CraftField): string[] | null {
  if (field.type === 'Sim ou não') return ['Sim', 'Não'];
  if (field.type === 'Lista de opções')
    return field.extra
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
  return null;
}

/** Contagem que vale para a conta: tecido 28 ct sobre 2 fios rende como 14 ct */
export function effectiveCount(text: string): number {
  const n = parseInt(text, 10) || 14;
  return n > 20 ? n / 2 : n;
}

/** Texto escuro ou claro, conforme o fundo */
export function inkFor(hex: string): string {
  const h = hex.replace('#', '');
  const light = [0, 2, 4].reduce(
    (a, i, k) => a + parseInt(h.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k],
    0,
  );
  return light > 110 ? '#2B2B2B' : '#F2F2F2';
}

export const MATERIAL_ICONS: Record<MaterialType, string> = {
  Linha: 'M12 3a9 9 0 1 0 .01 0M4 9c5-2 11-1 16 5M3.5 13c4-1.5 9-.5 13 5.5M9 3.5c5 1 9 4 11.5 8',
  Agulha: 'M5 19L19 5M17 3l4 4',
  Tecido: 'M4 4h16v16H4ZM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16',
  Outro: 'M4 8l8-5 8 5v9l-8 5-8-5ZM4 8l8 5 8-5M12 13v9',
};

/** Ícones da interface: path de 24×24 */
export const ICONS = {
  home: 'M3 11l9-8 9 8M5 9.5V21h14V9.5',
  recipe: 'M5 3h14v18H5ZM9 8h6M9 12h6M9 16h3',
  list: 'M10 6h10M10 12h10M10 18h10M3 6l1.5 1.5L7 4.5M3 12l1.5 1.5L7 10.5M3 18l1.5 1.5L7 16.5',
  board: 'M3 4h8v7H3ZM14 4h7v5h-7ZM3 15h6v5H3ZM13 13h8v7h-8Z',
  material: 'M4 8l8-5 8 5v9l-8 5-8-5ZM4 8l8 5 8-5M12 13v9',
  book: 'M12 6C10 4 7 4 3 4v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2ZM12 6v14',
  chat: 'M4 4h16v12H11l-5 5v-5H4ZM8 9h8M8 12h5',
  flag: 'M5 21V4h13l-3 4 3 4H5',
  boxes: 'M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z',
  note: 'M4 4h16v11l-5 5H4ZM15 20v-5h5',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  photo: 'M3 4h18v16H3ZM3 16l5-5 5 5 3-3 5 5M16 8h.01',
  arrow: 'M4 20L20 4M11 4h9v9',
  stroke: 'M3 17c3-9 6-9 7-3s4 4 5-2 3-6 6-5',
  hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V12M17 9a1.5 1.5 0 0 1 3 0v5c0 4-2.5 7-6.5 7-3 0-4.5-1-6-3.5L4.2 13.5a1.5 1.5 0 0 1 2.6-1.5L8 14',
  back: 'M20 12H4M10 6l-6 6 6 6',
  rows: 'M4 6h16M4 12h16M4 18h16',
  gallery: 'M4 4h7v9H4ZM13 4h7v6h-7ZM4 15h7v5H4ZM13 12h7v8h-7Z',
  heading: 'M7 8V6h10v2M12 6v12M9.5 18h5',
  textStyle: 'M4 7V4h12v3M10 4v14M7 18h6M17 14h4M19 12v8',
  insert: 'M4 5h16M4 10h9M4 15h9M4 20h16M18 9v7M14.5 12.5h7',
  bullets: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  numbers: 'M10 6h10M10 12h10M10 18h10M4 4l1.5-1v6M3.5 14.5c0-2 3-2 3 0 0 1.5-3 2-3 4h3',
  indent: 'M4 6h16M11 12h9M4 18h16M4 9.5l3 2.5-3 2.5',
  outdent: 'M4 6h16M11 12h9M4 18h16M7 9.5L4 12l3 2.5',
  left: 'M4 6h16M4 12h10M4 18h13',
  center: 'M4 6h16M7 12h10M5.5 18h13',
  right: 'M4 6h16M10 12h10M7 18h13',
  color: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z',
  palette:
    'M12 3a9 9 0 0 0 0 18c1.5 0 2-1 1.5-2.5S14 15.5 16 15.5h2a3 3 0 0 0 3-3.5c-.5-5-4.5-9-9-9ZM7.5 11h.01M10.5 7h.01M15.5 7.5h.01',
  tag: 'M12 3h8v8L11 20l-8-8ZM16 7h.01',
  smile: 'M12 3a9 9 0 1 0 .01 0M8.5 9.5h.01M15.5 9.5h.01M8 14c1.5 3 6.5 3 8 0',
  caption: 'M4 4h16v16H4ZM4 13h16M8 16.5h8',
  dropper: 'M4 20l1-4 9-9 3 3-9 9ZM13 6l5 5M15 8l2.5-3.5a1.8 1.8 0 0 1 2.5 2.5L17 9',
  swap: 'M8 9l4-4 4 4M8 15l4 4 4-4',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  grip: 'M4 6h16M4 12h16M4 18h16',
  pointer: 'M5 3l14 8-6 2-3 6Z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  pencil: 'M4 20l1-5L16 4l4 4L9 19ZM14 6l4 4',
  file: 'M6 3h8l5 5v13H6ZM14 3v5h5',
  up: 'M12 20V4M6 10l6-6 6 6',
  close: 'M5 5l14 14M19 5L5 19',
  check: 'M4 13l5 5L20 6',
  play: 'M7 4v16l12-8Z',
  dislike: 'M17 3v11l-5 7c-2 0-3-1-2.5-3l1-4H5c-1.5 0-2.5-1-2-3l2-6c.3-1.3 1-2 2.5-2ZM17 3h4v11h-4',
  undo: 'M7 4L2 9l5 5M2 9h12a5.5 5.5 0 0 1 0 11H9',
  redo: 'M17 4l5 5-5 5M22 9H10a5.5 5.5 0 0 0 0 11h5',
  search: 'M10 3a7 7 0 1 0 .01 0M15.5 15.5L21 21',
  sliders: 'M3 7h9M18 7h3M3 17h3M12 17h9M15 4.5a2.5 2.5 0 1 0 .01 0M9 14.5a2.5 2.5 0 1 0 .01 0',
} as const;
export type IconName = keyof typeof ICONS;

/** Ícones que a usuária pode dar a um artesanato novo */
export const CRAFT_ICONS: [string, string][] = [
  ['Vaso', 'M9 3h6M9.5 3c0 4-4.5 5-4.5 10 0 4 2 6 4 8h6c2-2 4-4 4-8 0-5-4.5-6-4.5-10M5.3 12h13.4'],
  [
    'Botão',
    'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18ZM9.5 9.5h.01M14.5 9.5h.01M9.5 14.5h.01M14.5 14.5h.01',
  ],
  ['Novelo', 'M12 3a9 9 0 1 0 .01 0M4 9c5-2 11-1 16 5M3.5 13c4-1.5 9-.5 13 5.5'],
  [
    'Tesoura',
    'M6 4l9 11.5M18 4L9 15.5M6.5 15a3 3 0 1 1 0 6a3 3 0 1 1 0-6ZM17.5 15a3 3 0 1 1 0 6a3 3 0 1 1 0-6Z',
  ],
  ['Pincel', 'M20 4L10.5 13.5M8.5 13c-3 0-4 2-4 4 0 1.5-1 2.5-2 3 4 1 9 0 9-4 0-1.5-1.2-3-3-3Z'],
  ['Lápis', 'M4 20l1-5L16 4l4 4L9 19ZM14 6l4 4'],
  ['Tecido', 'M4 4h16v16H4ZM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16'],
  ['Gota', 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z'],
  ['Folha', 'M5 19C4 9 10 4 20 4c0 10-5 16-15 15ZM5 19L14 10'],
  ['Coração', 'M12 20C5 15 3 12 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 12 19 15 12 20Z'],
  ['Estrela', 'M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.3L12 17l-5.6 3.2 1.2-6.3L3 9.6l6.3-.8Z'],
  ['Caixa', 'M4 8l8-5 8 5v9l-8 5-8-5ZM4 8l8 5 8-5M12 13v9'],
];
export const CRAFT_COLORS: [string, string][] = [
  ['Azul-água', '#9CC3C5'],
  ['Azul', '#B1BFDB'],
  ['Lilás', '#CDB9DE'],
  ['Rosa', '#E3B7BE'],
  ['Terracota', '#DBA38C'],
  ['Mostarda', '#E2C68A'],
  ['Verde', '#BCD0A6'],
  ['Areia', '#D9D6CC'],
];
