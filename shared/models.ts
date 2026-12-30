/**
 * Tipos dos dados do Ateliê, usados pelo Electron e pelo Angular.
 * Este arquivo não importa nada de Node nem de Angular.
 */

/** 'trico', 'croche', 'ponto-cruz' ou o id de um artesanato criado */
export type CraftId = string;

export type FieldType = 'Texto' | 'Número' | 'Lista de opções' | 'Sim ou não';

export interface CraftField {
  name: string;
  type: FieldType;
  /** Opções separadas por vírgula (lista) ou unidade de medida (número) */
  extra: string;
}

/** Artesanato criado pela usuária. Os três iniciais ficam em src/app/core/catalog.ts */
export interface CustomCraft {
  id: CraftId;
  name: string;
  color: string;
  /** Desenho do ícone: atributo `d` de um path 24×24 */
  icon: string;
  cats: string[];
  sizes: boolean;
  fields: CraftField[];
}

/** Arquivo guardado na pasta `arquivos`. O id é o nome do arquivo no disco */
export interface FileRef {
  id: string;
  name: string;
}

export type MaterialType = 'Linha' | 'Agulha' | 'Tecido' | 'Outro';
export type YarnFormat = 'Novelo' | 'Cone' | 'Meada';

export interface Material {
  id: string;
  type: MaterialType;
  /** Modelo da linha ou nome do material */
  name: string;
  brand: string;
  /** Cor da linha, tamanho da agulha ou cor e contagem do tecido */
  color: string;
  have: number;
  unit: string;
  use: CraftId[];
  photo: string | null;
  /** Cor mostrada na tabela */
  swatch: string;
  // Só para linhas
  code: string;
  lot: string;
  format: YarnFormat;
  weight: string;
  /** Fibra → porcentagem */
  fiber: Record<string, number>;
  meters: number;
  grams: number;
}

export type Status = 'Quero fazer' | 'Fazendo' | 'Concluído' | 'Abandonado';
export type RecipeOwn = 'Tenho' | 'Comprar' | 'Baixar grátis';

export interface ProjectMaterial {
  name: string;
  /** Presente quando está ligado a um item do inventário */
  materialId?: string;
  need: number;
  price: number;
}

export interface Step {
  id: string;
  title: string;
  text: string;
  /** Última carreira do passo (0 = não se aplica) */
  to: number;
  done: boolean;
}

export interface ThreadColor {
  id: string;
  name: string;
  code: string;
  hex: string;
  total: number;
  done: number;
}

export interface Size {
  name: string;
  measure: string;
  meters: string;
}

export interface Project {
  id: string;
  craftId: CraftId;
  name: string;
  recipe: string;
  designer: string;
  cat: string;
  kind: string;
  pattern: string;
  status: Status;
  disliked: boolean;
  own: RecipeOwn;
  /** aaaa-mm-dd ou '' */
  due: string;
  mats: ProjectMaterial[];
  /** Linhas e tecidos já descontados do inventário */
  spent: boolean;
  /** Campos da ficha que variam por artesanato (weight, gauge, tecido…) */
  details: Record<string, string>;
  sizes: Size[];
  photos: FileRef[];
  files: FileRef[];
  steps: Step[];
  row: number;
  rows: number;
  colors: ThreadColor[];
  notes: string;
}

export interface ListItem {
  id: string;
  text: string;
  done: boolean;
}

export interface CraftList {
  id: string;
  craftId: CraftId;
  title: string;
  items: ListItem[];
}

export type BoardItemType =
  'nota' | 'lista' | 'link' | 'foto' | 'receita' | 'cor' | 'cores' | 'documento' | 'titulo';

export interface BoardItem {
  id: string;
  type: BoardItemType;
  x: number;
  y: number;
  w: number;
  text: string;
  url: string;
  photo: string | null;
  projectId?: string;
  /** Paleta com várias cores (`cores`), do tempo em que não havia o cartão de uma cor (`cor`) */
  colors?: string[];
  /** Cartão de cor: como mostrar o código. Sem valor = hex */
  code?: 'hex' | 'rgb' | 'hsl' | 'off';
  noCaption?: boolean;
  /** Documento: mostra o começo do texto no quadro, em vez do ícone */
  preview?: boolean;
  /** Ids das etiquetas do quadro */
  labels?: string[];
  reactions?: string[];
  /** Cor de fundo escolhida, ou a cor do cartão de cor */
  color?: string;
  /** Cor da faixa de cima */
  strip?: string;
  /** Tamanho do conteúdo: 2 = letras, espaços e botões com o dobro do tamanho */
  scale?: number;
  /** Altura mínima, quando a nota foi esticada para baixo */
  h?: number;
  /** Nota ou documento com formatação. `text` guarda o mesmo conteúdo sem ela, para a busca */
  html?: string;
  align?: TextAlign;
  /** Lista. Sem `rows`, cada linha de `text` é um item */
  rows?: ListItem[];
  /** Da lista ou do documento */
  title?: string;
  /** Respondeu que não quer título na lista */
  noTitle?: boolean;
}
export type TextAlign = 'left' | 'center' | 'right';

/** Ponta de uma seta: um item do quadro ou um ponto livre */
export type ArrowEnd = { id: string } | { x: number; y: number };

export interface BoardLabel {
  id: string;
  name: string;
  color: string;
}

export interface Board {
  items: BoardItem[];
  labels?: BoardLabel[];
  arrows: { id: string; from: ArrowEnd; to: ArrowEnd }[];
  strokes: { id: string; points: [number, number][] }[];
  /** Posição relativa ao item quando `on` existe */
  comments: { id: string; on: string | null; x: number; y: number; text: string; open: boolean }[];
}

export interface InboxItem {
  id: string;
  type: 'nota' | 'link' | 'foto';
  text: string;
  url: string;
  photo: string | null;
  craftId: CraftId;
}

export interface ChatMessage {
  from: 'eu' | 'assistente';
  text: string;
  /** Conta aberta pela resposta */
  calc?: string;
  values?: Record<string, string>;
}

export interface Conversation {
  messages: ChatMessage[];
  calc: string;
  values: Record<string, string>;
}

export type ProjectsView = 'lista' | 'galeria';

export interface Preferences {
  /** Ordem das caixas na home */
  craftOrder: CraftId[];
  /** Caixas arrastadas: 'home' ou id do artesanato → id da caixa → posição */
  positions: Record<string, Record<string, { x: number; y: number }>>;
  /** Como a tela de projetos aparece. Sem valor = lista */
  projectsView?: ProjectsView;
  options: { brands: string[]; fibers: string[]; units: string[] };
  backup: { every: 'Todo dia' | 'Toda semana' | 'Nunca'; keep: number };
  ollama: { host: string; model: string };
}

export interface Data {
  crafts: CustomCraft[];
  projects: Project[];
  materials: Material[];
  lists: CraftList[];
  boards: Record<CraftId, Board>;
  inbox: InboxItem[];
  conversations: Record<CraftId, Conversation>;
  preferences: Preferences;
}

export type DataKey = keyof Data;

export const EMPTY_DATA: Data = {
  crafts: [],
  projects: [],
  materials: [],
  lists: [],
  boards: {},
  inbox: [],
  conversations: {},
  preferences: {
    craftOrder: [],
    positions: {},
    options: {
      brands: [],
      fibers: [
        'Merino',
        'Lã',
        'Alpaca',
        'Mohair',
        'Seda',
        'Algodão',
        'Linho',
        'Bambu',
        'Acrílico',
        'Náilon',
        'Poliéster',
      ],
      units: ['unidade', 'jogo', 'pote', 'metro', 'kg'],
    },
    backup: { every: 'Toda semana', keep: 7 },
    ollama: { host: 'http://localhost:11434', model: 'llama3.1:8b' },
  },
};

/** Nome de cada arquivo em `dados` */
export const DATA_FILES: Record<DataKey, string> = {
  crafts: 'artesanatos.json',
  projects: 'projetos.json',
  materials: 'materiais.json',
  lists: 'listas.json',
  boards: 'quadros.json',
  inbox: 'para-organizar.json',
  conversations: 'conversas.json',
  preferences: 'preferencias.json',
};

export const DATA_KEYS = Object.keys(DATA_FILES) as DataKey[];
