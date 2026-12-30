import { Component, computed, effect, input, output, signal, viewChild } from '@angular/core';
import type { Board, BoardItem, BoardLabel } from '../../../../shared/models';
import { Icon } from '../../ui/icon';
import { ColorPanel } from './color-panel';
import { ColorPicker } from './color-picker';
import { LabelMenu } from './label-menu';
import { TextCommand, TextTools } from './text-tools';

export type BoardAct =
  | 'voltar'
  | 'duplicar'
  | 'frente'
  | 'tras'
  | 'comentar'
  | 'titulo'
  | 'abrir'
  | 'renomear'
  | 'apagar';
type Panel = 'cor' | 'etiquetas' | 'reacoes' | 'codigo' | 'mais';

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
/** Barra lateral do quadro enquanto algo está selecionado */
@Component({
  selector: 'app-format-bar',
  imports: [Icon, ColorPanel, ColorPicker, LabelMenu, TextTools],
  host: {
    '(mousedown)': 'keepFocus($event)',
    '(document:pointerdown)': 'outside($event)',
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

  protected readonly codes = CODES;
  protected readonly reactions = REACTIONS;
  private readonly text = viewChild(TextTools);

  protected readonly single = computed(() => (this.count() === 1 ? this.items()[0] : undefined));
  protected readonly note = computed(() => {
    const item = this.single();
    return item?.type === 'nota' ? item : undefined;
  });
  protected readonly swatch = computed(() => {
    const item = this.single();
    return item?.type === 'cor' ? item : undefined;
  });
  protected readonly doc = computed(() => {
    const item = this.single();
    return item?.type === 'documento' ? item : undefined;
  });
  protected readonly codeLabel = computed(
    () => CODES.find((c) => c.value === (this.swatch()?.code ?? 'hex'))!.label,
  );
  protected readonly colorable = computed(() => this.items().some((i) => i.type !== 'foto'));
  protected readonly color = computed(() => this.items().find((i) => i.color)?.color ?? '');
  protected readonly strip = computed(() => this.items().find((i) => i.strip)?.strip ?? '');
  protected readonly canStrip = computed(() => this.items().some(hasStrip));

  protected readonly panel = signal<Panel | null>(null);
  protected readonly top = signal(0);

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
    return !!this.text()?.close() || open;
  }

  protected hasReaction(emoji: string): boolean {
    return this.items().every((i) => i.reactions?.includes(emoji));
  }

  protected toggle(panel: Panel, event: Event): void {
    const button = event.currentTarget as Element;
    this.top.set(
      Math.max(
        52,
        Math.min(button.getBoundingClientRect().top, innerHeight - (panel === 'cor' ? 440 : 340)),
      ),
    );
    this.panel.update((p) => (p === panel ? null : panel));
  }
  protected do(act: BoardAct): void {
    this.panel.set(null);
    this.act.emit(act);
  }
  protected react(emoji: string): void {
    this.reacted.emit({ emoji, on: !this.hasReaction(emoji) });
  }
  /** Clicar na barra não pode tirar o cursor da nota */
  protected keepFocus(event: MouseEvent): void {
    if (!(event.target as Element).closest('input')) event.preventDefault();
  }
  protected outside(event: Event): void {
    if (!(event.target as Element).closest('app-format-bar')) this.panel.set(null);
  }
}

/** Foto, cartão de cor e documento em ícone não têm onde mostrar a faixa */
export function hasStrip(item: BoardItem): boolean {
  if (item.type === 'documento') return !!item.preview;
  return item.type !== 'foto' && item.type !== 'cor';
}
