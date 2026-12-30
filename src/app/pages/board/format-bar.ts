import { Component, computed, effect, input, output, signal } from '@angular/core';
import type { Board, BoardItem, BoardLabel, TextAlign } from '../../../../shared/models';
import { CRAFT_COLORS, IconName } from '../../core/catalog';
import { Icon } from '../../ui/icon';
import { ColorPicker } from './color-picker';
import { LabelMenu } from './label-menu';

export type BoardAct = 'voltar' | 'duplicar' | 'frente' | 'tras' | 'comentar' | 'titulo' | 'apagar';
export interface TextCommand {
  name: string;
  value?: string;
  /** Escreve no cursor, em vez de mudar o que já está escrito */
  insert?: boolean;
}
type Panel = 'estilo' | 'inserir' | 'link' | 'cor' | 'etiquetas' | 'reacoes' | 'codigo' | 'mais';

const MARKS: { name: string; label: string; letter: string; keys: string }[] = [
  { name: 'bold', label: 'Negrito', letter: 'B', keys: ' (Ctrl+B)' },
  { name: 'italic', label: 'Itálico', letter: 'I', keys: ' (Ctrl+I)' },
  { name: 'strikeThrough', label: 'Riscado', letter: 'S', keys: '' },
  { name: 'underline', label: 'Sublinhado', letter: 'U', keys: ' (Ctrl+U)' },
];
const LISTS: { name: string; label: string; icon: IconName }[] = [
  { name: 'insertUnorderedList', label: 'Lista com marcadores', icon: 'bullets' },
  { name: 'insertOrderedList', label: 'Lista numerada', icon: 'numbers' },
];
const BLOCKS = [
  { value: 'h2', label: 'Título grande' },
  { value: 'h3', label: 'Título' },
  { value: 'div', label: 'Texto normal' },
  { value: 'h6', label: 'Texto pequeno' },
];
const TEXT_COLORS: [string, string][] = [
  ['Vermelho', '#b3261e'],
  ['Verde', '#2f6b3a'],
  ['Azul', '#2b5aa8'],
  ['Preto', '#2b2b2b'],
  ['Branco', '#ffffff'],
];
const COLORS: [string, string][] = [...CRAFT_COLORS, ['Branco', '#F2F2F2'], ['Grafite', '#2A2A2A']];
const CODES = [
  { value: 'hex', label: 'HEX' },
  { value: 'rgb', label: 'RGB' },
  { value: 'hsl', label: 'HSL' },
  { value: 'off', label: 'Sem código' },
] as const;
const REACTIONS: [string, string][] = [
  ['Amei', '❤️'],
  ['Gostei', '👍'],
  ['Não gostei', '👎'],
  ['Favorito', '⭐'],
  ['Lindo', '😍'],
  ['Em dúvida', '🤔'],
  ['Feito', '✅'],
  ['Comprar', '🛒'],
  ['Tricô ou crochê', '🧶'],
  ['Costura', '🧵'],
];
const NEXT: Record<TextAlign, TextAlign> = { left: 'center', center: 'right', right: 'left' };
const ALIGN_LABEL: Record<TextAlign, string> = {
  left: 'à esquerda',
  center: 'no centro',
  right: 'à direita',
};

/** Barra lateral do quadro enquanto algo está selecionado */
@Component({
  selector: 'app-format-bar',
  imports: [Icon, ColorPicker, LabelMenu],
  host: {
    '(mousedown)': 'keepFocus($event)',
    '(document:pointerdown)': 'outside($event)',
    '(document:selectionchange)': 'read()',
  },
  templateUrl: './format-bar.html',
  styleUrls: ['../../ui/tool.css', './format-bar.css'],
})
export class FormatBar {
  readonly items = input.required<readonly BoardItem[]>();
  /** Quantos selecionados, contando setas e traços */
  readonly count = input.required<number>();
  readonly board = input.required<Board>();
  readonly craft = input('');
  /** Id do cartão de cor recém-criado, que já abre com a escolha da cor */
  readonly fresh = input('');
  readonly command = output<TextCommand>();
  readonly patch = output<{ patch: Partial<BoardItem>; group?: string }>();
  readonly act = output<BoardAct>();
  readonly reacted = output<{ emoji: string; on: boolean }>();
  readonly labelCreated = output<BoardLabel>();
  readonly labelToggled = output<{ id: string; on: boolean }>();
  readonly labelChanged = output<{ id: string; patch: Partial<BoardLabel> }>();
  readonly labelRemoved = output<string>();
  readonly labelShown = output<string>();

  protected readonly marks = MARKS;
  protected readonly lists = LISTS;
  protected readonly blocks = BLOCKS;
  protected readonly textColors = TEXT_COLORS;
  protected readonly colors = COLORS;
  protected readonly codes = CODES;
  protected readonly reactions = REACTIONS;
  protected readonly alignLabel = ALIGN_LABEL;

  protected readonly single = computed(() => (this.count() === 1 ? this.items()[0] : undefined));
  protected readonly note = computed(() => {
    const item = this.single();
    return item?.type === 'nota' ? item : undefined;
  });
  protected readonly swatch = computed(() => {
    const item = this.single();
    return item?.type === 'cor' ? item : undefined;
  });
  protected readonly codeLabel = computed(
    () => CODES.find((c) => c.value === (this.swatch()?.code ?? 'hex'))!.label,
  );
  protected readonly colorable = computed(() => this.items().some((i) => i.type !== 'foto'));
  protected readonly color = computed(() => this.items().find((i) => i.color)?.color ?? '');
  protected readonly align = computed<TextAlign>(() => this.note()?.align ?? 'left');

  protected readonly panel = signal<Panel | null>(null);
  protected readonly top = signal(0);
  protected readonly on = signal<ReadonlySet<string>>(new Set());
  protected readonly hasText = signal(false);
  private range: Range | null = null;

  constructor() {
    effect(() => {
      if (!this.fresh()) return;
      this.top.set(64);
      this.panel.set('cor');
    });
  }

  /** Fecha o que estiver aberto. Devolve se havia algo */
  close(): boolean {
    const open = !!this.panel();
    this.panel.set(null);
    return open;
  }

  protected hasReaction(emoji: string): boolean {
    return this.items().every((i) => i.reactions?.includes(emoji));
  }

  /** Lê a formatação de onde está o cursor */
  protected read(): void {
    const selection = getSelection();
    const inside = field(selection?.anchorNode);
    this.hasText.set(!!inside && !selection!.isCollapsed);
    if (!inside) return this.on.set(new Set());
    const on = [...MARKS, ...LISTS].map((m) => m.name).filter((n) => document.queryCommandState(n));
    if (element(selection!.anchorNode)?.closest('a')) on.push('link');
    on.push(document.queryCommandValue('formatBlock') || 'div');
    this.on.set(new Set(on));
  }

  protected toggle(panel: Panel, event: Event): void {
    const button = event.currentTarget as Element;
    this.top.set(Math.max(52, Math.min(button.getBoundingClientRect().top, innerHeight - 340)));
    this.panel.update((p) => (p === panel ? null : panel));
  }
  protected run(name: string, value?: string, insert = false): void {
    this.panel.set(null);
    this.command.emit({ name, value, insert });
    this.read();
  }
  protected today(): void {
    this.run('insertText', new Date().toLocaleDateString('pt-BR'), true);
  }
  protected do(act: BoardAct): void {
    this.panel.set(null);
    this.act.emit(act);
  }
  protected react(emoji: string): void {
    this.reacted.emit({ emoji, on: !this.hasReaction(emoji) });
  }
  protected nextAlign(): void {
    this.patch.emit({ patch: { align: NEXT[this.align()] } });
  }

  // Digitar o endereço tira a seleção do texto, então ela é guardada e devolvida
  protected openLink(event: Event): void {
    if (this.on().has('link')) return this.run('unlink');
    this.range = getSelection()!.getRangeAt(0).cloneRange();
    this.toggle('link', event);
  }
  protected setLink(event: Event, address: string): void {
    event.preventDefault();
    const url = address.trim();
    const range = this.range;
    if (!url || !range) return;
    field(range.startContainer)?.focus();
    const selection = getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    this.run('createLink', /^(https?:|mailto:)/i.test(url) ? url : `https://${url}`);
  }

  /** Clicar na barra não pode tirar o cursor da nota */
  protected keepFocus(event: MouseEvent): void {
    if (!(event.target as Element).closest('input')) event.preventDefault();
  }
  protected outside(event: Event): void {
    if (!(event.target as Element).closest('app-format-bar')) this.panel.set(null);
  }
}

function element(node: Node | null | undefined): Element | null {
  return node instanceof Element ? node : (node?.parentElement ?? null);
}
function field(node: Node | null | undefined): HTMLElement | null {
  return element(node)?.closest<HTMLElement>('[contenteditable=true]') ?? null;
}
