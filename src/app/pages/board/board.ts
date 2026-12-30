import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import type {
  ArrowEnd,
  Board,
  BoardItem,
  BoardItemType,
  BoardLabel,
} from '../../../../shared/models';
import { IconName } from '../../core/catalog';
import { spotlight } from '../../core/spotlight';
import { Store, photoUrl } from '../../core/store';
import { newId } from '../../core/text';
import { Toast } from '../../core/toast';
import { imagesOf, pickedFiles } from '../../ui/files';
import { Icon } from '../../ui/icon';
import { Select } from '../../ui/select';
import { Shell } from '../../ui/shell';
import { Tabs } from '../../ui/tabs';
import { BoardList } from './board-list';
import { colorCode, colorName, isLightColor, parseColor } from './colors';
import { DocumentEditor, wordCount } from './document-editor';
import { BoardAct, FormatBar, hasStrip } from './format-bar';
import {
  Box,
  Camera,
  Point,
  around,
  arrowPath,
  boxFrom,
  clamp,
  contains,
  linePath,
  shifted,
  strokeBox,
  touches,
  zoomAt,
} from './geometry';
import { RichText, toHtml } from './rich-text';
import { TextCommand } from './text-tools';

type Tool = 'Selecionar' | 'Mão' | 'Seta' | 'Traço' | 'Comentário' | 'Apagar';
type Handle = 'corner' | 'side' | 'bottom';
type Action =
  | { kind: 'pan'; from: Point; camera: Camera }
  /** `click`: o que fazer se soltar sem arrastar */
  | { kind: 'move'; from: Point; board: Board; key: string; moved: boolean; click: () => void }
  | {
      kind: 'size';
      handle: Handle;
      from: Point;
      item: BoardItem;
      h: number;
      board: Board;
      key: string;
    }
  | { kind: 'select'; from: Point; keep: ReadonlySet<string> }
  | { kind: 'draw' }
  | { kind: 'arrow'; from: ArrowEnd };

const TOOLS: { name: Tool; icon: IconName; hint: string }[] = [
  { name: 'Selecionar', icon: 'pointer', hint: '' },
  { name: 'Mão', icon: 'hand', hint: 'Arraste para mover a tela' },
  { name: 'Seta', icon: 'arrow', hint: 'Arraste de um item até outro' },
  { name: 'Traço', icon: 'stroke', hint: 'Desenhe por cima de qualquer coisa' },
  { name: 'Comentário', icon: 'chat', hint: 'Clique onde quer comentar' },
  { name: 'Apagar', icon: 'trash', hint: 'Clique no que quer apagar' },
];
const ADD: { label: string; type: BoardItemType; icon: IconName }[] = [
  { label: 'Nota', type: 'nota', icon: 'note' },
  { label: 'Título', type: 'titulo', icon: 'heading' },
  { label: 'Documento', type: 'documento', icon: 'file' },
  { label: 'Link', type: 'link', icon: 'link' },
  { label: 'Lista', type: 'lista', icon: 'list' },
  { label: 'Receita', type: 'receita', icon: 'recipe' },
  { label: 'Cores', type: 'cor', icon: 'palette' },
];
const WIDTHS: Partial<Record<BoardItemType, number>> = {
  foto: 260,
  lista: 270,
  documento: 150,
  titulo: 420,
};
const NOTE_COLOR = '#e2c68a';
const FIRST_COLOR = '#9A7342';
/** Menos que isso, em pixels, é clique e não arrasto */
const DRAG_START = 4;
const FIELDS = 'textarea, input, select, [contenteditable=true]';

/** Onde cada quadro estava, enquanto o app está aberto */
const cameras = new Map<string, Camera>();

/** Quadro livre: fotos, notas, listas, setas, traços e comentários */
@Component({
  selector: 'app-board',
  imports: [
    NgTemplateOutlet,
    DocumentEditor,
    Shell,
    Tabs,
    Select,
    Icon,
    RouterLink,
    BoardList,
    FormatBar,
    RichText,
  ],
  // Mover e soltar valem no documento todo: o arrasto pode passar por cima da barra
  host: {
    '(document:paste)': 'paste($event)',
    '(document:keydown)': 'keydown($event)',
    '(document:keyup)': 'keyup($event)',
    '(document:pointermove)': 'move($event)',
    '(document:pointerup)': 'up($event)',
    '(document:pointercancel)': 'cancel()',
    '(window:blur)': 'space.set(false)',
  },
  templateUrl: './board.html',
  styleUrls: ['./board.css', '../../ui/tool.css'],
})
export class BoardPage {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly view = viewChild.required<ElementRef<HTMLElement>>('view');
  private readonly toast = inject(Toast);
  private readonly bar = viewChild(FormatBar);
  private readonly lists = viewChildren(BoardList);
  readonly craft = input.required<string>();
  readonly item = input<string>();
  readonly v = input<string>();

  protected readonly tools = TOOLS;
  protected readonly add = ADD;
  protected readonly photoUrl = photoUrl;
  protected readonly tool = signal<Tool>('Selecionar');
  protected readonly hint = computed(() => TOOLS.find((t) => t.name === this.tool())?.hint);
  protected readonly board = computed(() => this.store.board(this.craft()));
  protected readonly crafts = computed(() =>
    this.store.crafts().map((c) => ({ id: c.id, label: c.name })),
  );
  protected readonly empty = computed(() => {
    const b = this.board();
    return !b.items.length && !b.arrows.length && !b.strokes.length && !b.comments.length;
  });
  protected readonly projects = computed(() => [
    { value: '', label: 'Escolha a receita' },
    ...this.store
      .projects()
      .filter((p) => p.craftId === this.craft())
      .map((p) => ({ value: p.id, label: p.name })),
  ]);

  protected readonly camera = signal<Camera>({ x: 0, y: 0, z: 1 });
  protected readonly percent = computed(() => Math.round(this.camera().z * 100));
  /** Distância entre os pontos do fundo. Bem longe, mostra menos pontos */
  protected readonly dots = computed(() => {
    const { z } = this.camera();
    return z * (z < 0.25 ? 80 : z < 0.6 ? 20 : 10);
  });
  protected readonly space = signal(false);
  protected readonly panning = signal(false);

  private readonly marked = signal<ReadonlySet<string>>(new Set());
  /** Selecionados que ainda existem: Desfazer pode ter tirado algum */
  protected readonly selected = computed<ReadonlySet<string>>(() => {
    const [b, marked] = [this.board(), this.marked()];
    const all = [...b.items, ...b.arrows, ...b.strokes, ...b.comments];
    return new Set(all.map((x) => x.id).filter((id) => marked.has(id)));
  });
  protected readonly selectedItems = computed(() =>
    this.board().items.filter((i) => this.selected().has(i.id)),
  );
  /** Item em que se está escrevendo */
  protected readonly editing = signal('');
  private readonly openId = signal('');
  /** Documento aberto na janela de escrita */
  protected readonly openDoc = computed(() =>
    this.board().items.find((i) => i.id === this.openId() && i.type === 'documento'),
  );
  protected readonly wordCount = wordCount;
  /** Cartão de cor recém-criado */
  protected readonly fresh = signal('');
  protected readonly craftName = computed(() => this.store.craft(this.craft())?.name ?? '');
  protected readonly marquee = signal<Box | null>(null);

  private readonly heights = signal<Record<string, number>>({});
  private readonly sketch = signal<{
    points?: [number, number][];
    from?: ArrowEnd;
    to?: ArrowEnd;
  } | null>(null);
  private action: Action | null = null;

  constructor() {
    effect(() => {
      const craft = this.craft();
      untracked(() => {
        this.clear();
        this.camera.set(cameras.get(craft) ?? { x: 0, y: 0, z: 1 });
        if (!cameras.has(craft)) this.later(() => this.findItems());
      });
    });
    effect(() => cameras.set(untracked(this.craft), this.camera()));
    effect(() => {
      this.v();
      const id = this.item();
      if (id) this.later(() => this.goTo(id));
    });
    // As setas e a seleção precisam da altura de cada item
    afterRenderEffect(() => {
      this.board();
      this.measure();
    });
  }

  /** Depois que a tela mostrar a mudança que acabou de ser feita */
  private later(run: () => void): void {
    afterNextRender(run, { injector: this.injector });
  }

  protected measure(): void {
    const found: Record<string, number> = {};
    this.view()
      .nativeElement.querySelectorAll<HTMLElement>('[data-item]')
      .forEach((el) => (found[el.dataset['item']!] = el.offsetHeight));
    const old = this.heights();
    const keys = Object.keys(found);
    if (keys.length !== Object.keys(old).length || keys.some((k) => found[k] !== old[k]))
      this.heights.set(found);
  }

  // ---------------------------------------------------------------- tela e zoom

  /** Onde o ponteiro está dentro da área do quadro, em pixels da tela */
  private onScreen(event: MouseEvent): Point {
    const r = this.view().nativeElement.getBoundingClientRect();
    return { x: event.clientX - r.left, y: event.clientY - r.top };
  }
  /** O mesmo ponto nas medidas do quadro */
  private point(event: MouseEvent): Point {
    const at = this.onScreen(event);
    const c = this.camera();
    return { x: (at.x - c.x) / c.z, y: (at.y - c.y) / c.z };
  }
  private middle(): Point {
    const el = this.view().nativeElement;
    return { x: el.clientWidth / 2, y: el.clientHeight / 2 };
  }
  /** Rodinha ou dois dedos movem a tela; com Ctrl, ou pinça no touchpad, muda o zoom */
  protected wheel(event: WheelEvent): void {
    event.preventDefault();
    const c = this.camera();
    if (event.ctrlKey || event.metaKey) {
      const step = Math.exp(-clamp(event.deltaY, -16, 16) * 0.01);
      return this.camera.set(zoomAt(c, this.onScreen(event), c.z * step));
    }
    const sideways = event.shiftKey && !event.deltaX;
    const [dx, dy] = sideways ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
    this.camera.set({ ...c, x: c.x - dx, y: c.y - dy });
  }
  protected zoom(factor: number): void {
    this.camera.update((c) => zoomAt(c, this.middle(), c.z * factor));
  }
  protected resetZoom(): void {
    this.camera.update((c) => zoomAt(c, this.middle(), 1));
  }
  private bounds(): Box | null {
    const b = this.board();
    return around([
      ...b.items.map((i) => this.itemBox(i)),
      ...b.strokes.map((s) => strokeBox(s.points)),
      ...this.comments().map((c) => ({ x: c.x, y: c.y, w: 32, h: 32 })),
    ]);
  }
  protected showAll(box = this.bounds()): void {
    if (!box) return this.resetZoom();
    const m = this.middle();
    const z = clamp(Math.min((2 * m.x - 80) / box.w, (2 * m.y - 160) / box.h), 0.1, 1);
    this.camera.set({ x: m.x - (box.x + box.w / 2) * z, y: m.y - (box.y + box.h / 2) * z, z });
  }
  /** Ao abrir, não deixa a tela vazia se está tudo fora dela */
  private findItems(): void {
    this.measure();
    const c = this.camera();
    const m = this.middle();
    const screen = { x: -c.x / c.z, y: -c.y / c.z, w: (2 * m.x) / c.z, h: (2 * m.y) / c.z };
    const { items } = this.board();
    if (items.length && !items.some((i) => touches(screen, this.itemBox(i)))) this.showAll();
  }
  /** Chegada pela busca */
  private goTo(id: string): void {
    this.measure();
    const item = this.board().items.find((i) => i.id === id);
    const target = item ? this.itemBox(item) : this.comments().find((c) => c.id === id);
    if (!target) return;
    const m = this.middle();
    const box = { w: 0, h: 0, ...target };
    this.camera.set({ x: m.x - box.x - box.w / 2, y: m.y - box.y - box.h / 2, z: 1 });
    spotlight(`[data-id="${CSS.escape(id)}"]`);
  }

  // ---------------------------------------------------------------- seleção

  protected clear(): void {
    this.fresh.set('');
    this.stopEditing();
    this.marked.set(new Set());
  }
  protected pickTool(tool: Tool): void {
    this.clear();
    this.tool.set(tool);
  }
  private stopEditing(): void {
    if (!this.editing()) return;
    this.editing.set('');
    (document.activeElement as HTMLElement | null)?.blur();
    getSelection()?.removeAllRanges();
  }
  /** Tudo o que a caixa toca. Setas e traços só entram inteiros, porque ocupam muito espaço */
  private inside(area: Box): string[] {
    const b = this.board();
    const arrowBox = (from: ArrowEnd, to: ArrowEnd) => {
      const ends = [this.box(from), this.box(to)];
      return ends[0] && ends[1] ? around(ends as Box[]) : null;
    };
    return [
      ...b.items.filter((i) => touches(area, this.itemBox(i))),
      ...b.strokes.filter((s) => contains(area, strokeBox(s.points))),
      ...b.arrows.filter((a) => {
        const box = arrowBox(a.from, a.to);
        return box && contains(area, box);
      }),
      ...this.comments().filter((c) => !c.on && touches(area, { x: c.x, y: c.y, w: 32, h: 32 })),
    ].map((x) => x.id);
  }

  /** Entra no texto do item. Com `at`, o cursor vai para onde foi o clique */
  protected edit(id: string, field?: HTMLElement | null, at?: Point): void {
    this.marked.set(new Set([id]));
    if (this.editing() === id) return;
    this.editing.set(id);
    if (!field) return;
    this.later(() => {
      field.focus();
      const caret = at && document.caretPositionFromPoint(at.x, at.y);
      if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) {
        const end = caret?.offsetNode === field ? caret.offset : field.value.length;
        field.setSelectionRange(end, end);
      } else if (caret && field.contains(caret.offsetNode)) {
        getSelection()?.collapse(caret.offsetNode, caret.offset);
      } else {
        getSelection()?.selectAllChildren(field);
        getSelection()?.collapseToEnd();
      }
    });
  }
  /** Primeiro campo do item, ou o que está embaixo do ponteiro */
  private fieldAt(id: string, at?: Point): HTMLElement | undefined {
    return this.under(id, '[data-field]', at);
  }
  /** Pela posição, porque fora da edição os textos não recebem o clique */
  private under<T extends HTMLElement>(id: string, selector: string, at?: Point): T | undefined {
    const all = this.view().nativeElement.querySelectorAll<T>(
      `[data-item="${CSS.escape(id)}"] :is(${selector})`,
    );
    return [...all].find(
      (el) =>
        !at ||
        [...el.getClientRects()].some(
          (r) => at.x >= r.left && at.x <= r.right && at.y >= r.top && at.y <= r.bottom,
        ),
    );
  }
  /** Chegar pelo teclado em um campo da lista também seleciona a lista */
  protected focusList(id: string, event: FocusEvent): void {
    if ((event.target as Element).matches('[data-field]')) this.edit(id);
  }
  /** Duplo clique ou Enter abre o documento */
  protected open(item: BoardItem): void {
    if (item.type !== 'documento' || this.tool() !== 'Selecionar') return;
    this.stopEditing();
    this.openId.set(item.id);
  }
  /** Enter termina o título; Shift+Enter quebra a linha */
  protected finish(event: Event): void {
    if ((event as KeyboardEvent).shiftKey) return;
    event.preventDefault();
    this.clear();
  }
  protected sheetColor(item: BoardItem): string {
    return item.color && item.color !== 'transparent' ? item.color : '#383838';
  }
  protected closeDocument(): void {
    this.openId.set('');
  }
  private clicked(item: BoardItem, event: MouseEvent): void {
    this.marked.set(new Set([item.id]));
    const at = { x: event.clientX, y: event.clientY };
    const link = this.under<HTMLAnchorElement>(item.id, '.rich a', at);
    if (link) return void window.open(link.href);
    const field =
      this.fieldAt(item.id, at) ??
      (['nota', 'titulo'].includes(item.type) && this.fieldAt(item.id));
    if (field) this.edit(item.id, field, at);
  }

  // ---------------------------------------------------------------- teclado

  protected keydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape' && this.bar()?.close()) return;
    if (event.key === 'Escape') return this.editing() ? this.stopEditing() : this.clear();
    const ctrl = (event.ctrlKey || event.metaKey) && !event.altKey;
    const key = event.key.toLowerCase();
    if (ctrl && ['=', '+', '-', '0'].includes(key)) {
      event.preventDefault();
      return key === '0' ? this.resetZoom() : this.zoom(key === '-' ? 1 / 1.25 : 1.25);
    }
    if (target.closest(FIELDS)) return;
    if (key === ' ' && this.view().nativeElement.matches(':hover')) {
      event.preventDefault();
      this.space.set(true);
    } else if (ctrl && key === 'a') {
      event.preventDefault();
      const b = this.board();
      const all = [...b.items, ...b.arrows, ...b.strokes, ...b.comments];
      this.tool.set('Selecionar');
      this.marked.set(new Set(all.map((x) => x.id)));
    } else if (!this.selected().size) {
      return;
    } else if (key === 'enter' && this.selected().size === 1 && !target.closest('button, a')) {
      const item = this.selectedItems()[0];
      if (item) this.open(item);
    } else if (key === 'delete' || key === 'backspace') {
      event.preventDefault();
      this.remove(this.selected());
    } else if (ctrl && key === 'd') {
      event.preventDefault();
      this.duplicate();
    }
  }
  protected keyup(event: KeyboardEvent): void {
    if (event.key !== ' ' || !this.space()) return;
    // Sem isso, soltar o espaço aperta o último botão clicado
    event.preventDefault();
    this.space.set(false);
  }

  // ---------------------------------------------------------------- desenho

  protected readonly arrows = computed(() => {
    const all = this.board().arrows.map((a) => ({ id: a.id, d: this.arrow(a.from, a.to) }));
    const sketch = this.sketch();
    if (sketch?.from && sketch.to)
      all.push({ id: 'rascunho', d: this.arrow(sketch.from, sketch.to) });
    return all.filter((a) => a.d);
  });
  protected readonly strokes = computed(() => {
    const all = this.board().strokes.map((s) => ({ id: s.id, d: linePath(s.points) }));
    const points = this.sketch()?.points;
    if (points && points.length > 1) all.push({ id: 'rascunho', d: linePath(points) });
    return all;
  });
  protected readonly comments = computed(() =>
    this.board().comments.map((c) => {
      const on = this.board().items.find((i) => i.id === c.on);
      return { ...c, x: c.x + (on?.x ?? 0), y: c.y + (on?.y ?? 0) };
    }),
  );

  private itemBox(item: BoardItem): Box {
    return { x: item.x, y: item.y, w: item.w, h: this.heights()[item.id] ?? 120 };
  }
  private box(end: ArrowEnd): Box | null {
    if (!('id' in end)) return { ...end, w: 0, h: 0 };
    const item = this.board().items.find((i) => i.id === end.id);
    return item ? this.itemBox(item) : null;
  }
  private arrow(from: ArrowEnd, to: ArrowEnd): string {
    const [a, b] = [this.box(from), this.box(to)];
    return a && b ? arrowPath(a, b) : '';
  }

  protected fill(item: BoardItem): string | null {
    return item.type === 'foto' ||
      item.type === 'cor' ||
      (item.type === 'documento' && !item.preview)
      ? null
      : (item.color ?? (item.type === 'nota' ? NOTE_COLOR : null));
  }
  protected stripOf(item: BoardItem): string | null {
    return item.strip && hasStrip(item) ? `7px solid ${item.strip}` : null;
  }
  protected isLight(item: BoardItem): boolean {
    const color = this.fill(item);
    return !!color && isLightColor(color);
  }
  protected readonly isLightColor = isLightColor;
  protected code(item: BoardItem): string {
    const format = item.code ?? 'hex';
    return format === 'off' ? '' : colorCode(item.color!, format);
  }
  protected labelsOf(item: BoardItem): BoardLabel[] {
    return (this.board().labels ?? []).filter((l) => item.labels?.includes(l.id));
  }
  protected html(item: BoardItem): string {
    return item.html ?? toHtml(item.text);
  }
  protected isBlank(item: BoardItem): boolean {
    return !item.text.trim() && !/<(li|hr)/.test(item.html ?? '');
  }

  // ---------------------------------------------------------------- mudanças

  private change(patch: Partial<Board>, group = ''): void {
    this.store.updateBoard(this.craft(), patch, group);
  }
  protected setItem(id: string, patch: Partial<BoardItem>, group = ''): void {
    this.change(
      { items: this.board().items.map((i) => (i.id === id ? { ...i, ...patch } : i)) },
      group,
    );
  }
  protected setComment(id: string, patch: { text?: string; open?: boolean }): void {
    this.change(
      { comments: this.board().comments.map((c) => (c.id === id ? { ...c, ...patch } : c)) },
      `comentario:${id}`,
    );
  }
  private setSelected(
    patch: Partial<BoardItem> | ((item: BoardItem) => Partial<BoardItem>),
    group = '',
  ): void {
    const ids = this.selected();
    this.change(
      {
        items: this.board().items.map((i) =>
          ids.has(i.id) ? { ...i, ...(typeof patch === 'function' ? patch(i) : patch) } : i,
        ),
      },
      group,
    );
  }
  protected styleSelected(change: { patch: Partial<BoardItem>; group?: string }): void {
    const { color } = change.patch;
    const group = change.group && `${change.group}:${[...this.selected()]}`;
    this.setSelected(color ? (i) => recolored(i, color) : change.patch, group);
  }
  /** Código digitado no próprio cartão. Se não for uma cor, volta o anterior */
  protected writeCode(item: BoardItem, field: HTMLInputElement): void {
    const format = item.code === 'off' ? 'hex' : item.code;
    const color = parseColor(field.value, format);
    if (color && field.value !== this.code(item)) this.setItem(item.id, recolored(item, color));
    const now = this.board().items.find((i) => i.id === item.id);
    if (now) field.value = this.code(now);
  }

  // ---------------------------------------------------------------- etiquetas e reações

  protected createLabel(label: BoardLabel): void {
    const ids = this.selected();
    this.change({
      labels: [...(this.board().labels ?? []), label],
      items: this.board().items.map((i) =>
        ids.has(i.id) ? { ...i, labels: [...(i.labels ?? []), label.id] } : i,
      ),
    });
  }
  protected toggleLabel({ id, on }: { id: string; on: boolean }): void {
    this.setSelected((i) => ({ labels: toggled(i.labels, id, on) }));
  }
  protected react({ emoji, on }: { emoji: string; on: boolean }): void {
    this.setSelected((i) => ({ reactions: toggled(i.reactions, emoji, on) }));
  }
  protected changeLabel({ id, patch }: { id: string; patch: Partial<BoardLabel> }): void {
    this.change({
      labels: this.board().labels?.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  }
  protected removeLabel(id: string): void {
    const b = this.board();
    const name = b.labels?.find((l) => l.id === id)?.name;
    this.change({
      labels: b.labels?.filter((l) => l.id !== id),
      items: b.items.map((i) =>
        i.labels?.includes(id) ? { ...i, labels: toggled(i.labels, id, false) } : i,
      ),
    });
    this.toast.show(`Etiqueta “${name}” excluída.`, true);
  }
  protected showLabel(id: string): void {
    const used = this.board().items.filter((i) => i.labels?.includes(id));
    this.stopEditing();
    this.marked.set(new Set(used.map((i) => i.id)));
    this.showAll(around(used.map((i) => this.itemBox(i))));
  }
  protected remove(ids: ReadonlySet<string>): void {
    const gone = (e: ArrowEnd) => 'id' in e && ids.has(e.id);
    const b = this.board();
    this.stopEditing();
    this.change({
      items: b.items.filter((i) => !ids.has(i.id)),
      arrows: b.arrows.filter((a) => !ids.has(a.id) && !gone(a.from) && !gone(a.to)),
      strokes: b.strokes.filter((s) => !ids.has(s.id)),
      comments: b.comments.filter((c) => !ids.has(c.id) && !(c.on && ids.has(c.on))),
    });
  }
  /** Copia os selecionados, com as setas e os comentários que estão entre eles */
  private duplicate(): void {
    const ids = this.selected();
    const b = this.board();
    const copies = new Map([...ids].map((id) => [id, newId()]));
    const kept = (e: ArrowEnd) => !('id' in e) || ids.has(e.id);
    const end = (e: ArrowEnd): ArrowEnd => ('id' in e ? { id: copies.get(e.id)! } : e);
    const copy = <T extends { id: string }>(x: T): T => ({ ...x, id: copies.get(x.id) ?? newId() });
    const added: Board = {
      items: b.items.filter((i) => ids.has(i.id)).map(copy),
      strokes: b.strokes.filter((s) => ids.has(s.id)).map(copy),
      arrows: b.arrows
        .filter(
          (a) => kept(a.from) && kept(a.to) && (ids.has(a.id) || ('id' in a.from && 'id' in a.to)),
        )
        .map((a) => ({ ...copy(a), from: end(a.from), to: end(a.to) })),
      comments: b.comments
        .filter((c) => (c.on ? ids.has(c.on) : ids.has(c.id)))
        .map((c) => ({ ...copy(c), on: c.on && copies.get(c.on)! })),
    };
    const every = Object.values(added).flatMap((list) => list.map((x: { id: string }) => x.id));
    const moved = shifted(added, new Set(every), 24, 24);
    this.stopEditing();
    this.change({
      items: [...b.items, ...moved.items],
      strokes: [...b.strokes, ...moved.strokes],
      arrows: [...b.arrows, ...moved.arrows],
      comments: [...b.comments, ...moved.comments],
    });
    this.marked.set(new Set(every));
  }
  protected act(act: BoardAct): void {
    const ids = this.selected();
    const { items } = this.board();
    const [chosen, others] = [
      items.filter((i) => ids.has(i.id)),
      items.filter((i) => !ids.has(i.id)),
    ];
    switch (act) {
      case 'voltar':
        return this.clear();
      case 'apagar':
        return this.remove(ids);
      case 'duplicar':
        return this.duplicate();
      case 'frente':
        return this.change({ items: [...others, ...chosen] });
      case 'tras':
        return this.change({ items: [...chosen, ...others] });
      case 'titulo':
        this.edit(chosen[0].id);
        return this.lists()
          .find((l) => l.item().id === chosen[0].id)
          ?.addTitle();
      case 'abrir':
        return this.open(chosen[0]);
      case 'renomear':
        return this.edit(chosen[0].id, this.fieldAt(chosen[0].id));
      case 'comentar':
        return this.addComment(chosen[0].id, { x: chosen[0].w - 16, y: -16 });
    }
  }

  /** Formatação da nota. Fora do texto, vale para a nota inteira */
  protected format(command: TextCommand): void {
    const id = this.selectedItems()[0]?.id;
    const field = id && this.fieldAt(id);
    if (!field) return;
    const run = () => document.execCommand(command.name, false, command.value);
    if (this.editing() === id && field.contains(document.activeElement)) return void run();
    this.editing.set(id);
    this.later(() => {
      field.focus();
      getSelection()?.selectAllChildren(field);
      if (command.insert) getSelection()?.collapseToEnd();
      run();
      this.stopEditing();
    });
  }

  protected addItem(type: BoardItemType, extra: Partial<BoardItem> = {}, at?: Point): string {
    const step = (this.board().items.length % 6) * 24;
    const c = this.camera();
    const m = this.middle();
    const place = at ?? {
      x: (m.x - c.x) / c.z - 130 + step,
      y: (m.y - c.y) / c.z - 100 + step,
    };
    const id = newId();
    const item: BoardItem = {
      id,
      type,
      ...place,
      w: WIDTHS[type] ?? 230,
      text: '',
      url: '',
      photo: null,
      ...extra,
    };
    if (type === 'cor') Object.assign(item, { color: FIRST_COLOR, text: colorName(FIRST_COLOR) });
    if (type === 'lista') item.rows = [{ id: newId(), text: '', done: false }];
    this.stopEditing();
    this.change({ items: [...this.board().items, item] });
    this.tool.set('Selecionar');
    this.fresh.set('');
    this.marked.set(new Set([id]));
    return id;
  }
  /** Cria e já deixa pronto para escrever */
  protected create(type: BoardItemType): void {
    const id = this.addItem(type);
    if (type === 'cor') return this.fresh.set(id);
    if (type === 'documento') return this.openId.set(id);
    this.later(() => {
      const field = this.fieldAt(id);
      if (field) this.edit(id, field);
    });
  }
  private addComment(on: string | null, at: Point): void {
    const id = newId();
    this.stopEditing();
    this.change(
      { comments: [...this.board().comments, { id, on, ...at, text: '', open: true }] },
      `comentario:${id}`,
    );
    this.later(() =>
      this.view()
        .nativeElement.querySelector<HTMLElement>(`[data-comment="${id}"] textarea`)
        ?.focus(),
    );
  }
  protected pickFiles(event: Event): void {
    void this.addPhotos(pickedFiles(event));
  }
  protected async addPhotos(files: File[], at?: Point): Promise<void> {
    const ids: string[] = [];
    for (const file of files.filter((f) => f.type.startsWith('image/'))) {
      const n = ids.length * 24;
      const place = at && { x: at.x + n, y: at.y + n };
      ids.push(this.addItem('foto', { photo: (await this.store.addFile(file)).id }, place));
    }
    if (ids.length) this.marked.set(new Set(ids));
  }
  protected paste(event: ClipboardEvent): void {
    if (this.openDoc()) return;
    const images = imagesOf(event.clipboardData);
    if (!images.length) return;
    event.preventDefault();
    void this.addPhotos(images);
  }
  protected dropFiles(event: DragEvent): void {
    event.preventDefault();
    void this.addPhotos(imagesOf(event.dataTransfer), this.point(event));
  }
  protected setColor(item: BoardItem, index: number, color: string): void {
    this.setItem(
      item.id,
      { colors: item.colors?.map((c, i) => (i === index ? color : c)) },
      `cor:${item.id}:${index}`,
    );
  }
  protected addColor(item: BoardItem): void {
    this.setItem(item.id, { colors: [...(item.colors ?? []), '#CDB9DE'] });
  }
  protected projectOf(item: BoardItem) {
    return this.store.project(item.projectId ?? '');
  }
  protected href(url: string): string | null {
    return /^(https?:\/\/|www\.)\S+$/i.test(url)
      ? (url.startsWith('www.') ? 'https://' : '') + url
      : null;
  }
  protected pickCraft(id: string): void {
    this.tool.set('Selecionar');
    void this.router.navigate(['/a', id, 'quadro']);
  }

  // ---------------------------------------------------------------- ponteiro

  protected down(event: PointerEvent): void {
    const target = event.target as Element;
    this.fresh.set('');
    // Mover a tela: mão, espaço, botão do meio ou botão direito
    if (event.button === 1 || event.button === 2 || this.space() || this.tool() === 'Mão') {
      this.action = { kind: 'pan', from: this.onScreen(event), camera: this.camera() };
      this.panning.set(true);
      this.keepFocus = true;
      return;
    }
    if (event.button) return;
    const at = this.point(event);
    const id = target.closest<HTMLElement>('[data-item]')?.dataset['item'];
    const comment = target.closest<HTMLElement>('[data-comment]')?.dataset['comment'];
    const lineId = target.closest('[data-line]')?.getAttribute('data-line');
    const item = this.board().items.find((i) => i.id === id);

    switch (this.tool()) {
      case 'Apagar': {
        event.preventDefault();
        const gone = comment ?? lineId ?? id;
        if (gone) this.remove(new Set([gone]));
        return;
      }
      case 'Comentário':
        if (comment) return;
        this.addComment(id ?? null, { x: at.x - (item?.x ?? 0), y: at.y - (item?.y ?? 0) });
        this.tool.set('Selecionar');
        // Sem isso, o clique tira o cursor do comentário novo
        this.keepFocus = true;
        return;
      case 'Traço':
        this.action = { kind: 'draw' };
        this.sketch.set({ points: [[at.x, at.y]] });
        return;
      case 'Seta':
        this.action = { kind: 'arrow', from: id ? { id } : at };
        return;
    }

    if (comment) return;
    const hit = lineId ?? id;
    if (!hit) {
      const keep = event.shiftKey ? this.selected() : new Set<string>();
      this.stopEditing();
      this.marked.set(keep);
      this.action = { kind: 'select', from: at, keep };
      return;
    }
    if (hit !== this.editing()) this.stopEditing();
    const handle = target.closest<HTMLElement>('[data-size]')?.dataset['size'] as Handle;
    const start = { from: at, board: this.board(), key: newId() };
    if (item && handle) {
      this.keepFocus = true;
      this.marked.set(new Set([item.id]));
      const h = this.itemBox(item).h;
      this.action = { kind: 'size', handle, item, h, ...start };
      return;
    }
    // Campos e botões funcionam normalmente
    if (item && target.closest(`a, button, label, ${FIELDS}`)) {
      if (!this.selected().has(item.id)) this.marked.set(new Set([item.id]));
      return;
    }
    const before = this.selected();
    if (event.shiftKey) {
      const next = new Set(before);
      if (!next.delete(hit)) next.add(hit);
      this.marked.set(next);
      if (!next.has(hit)) return;
    } else if (!before.has(hit)) this.marked.set(new Set([hit]));
    const click = () => {
      if (event.shiftKey) return;
      if (item) this.clicked(item, event);
      else this.marked.set(new Set([hit]));
    };
    this.action = { kind: 'move', moved: false, click, ...start };
  }
  /** Impede que este clique mude o foco ou comece a selecionar texto */
  private keepFocus = false;
  protected mousedown(event: MouseEvent): void {
    // O botão do meio ligaria a rolagem automática do Windows
    if (event.button === 1 || this.keepFocus) event.preventDefault();
    this.keepFocus = false;
  }

  protected move(event: PointerEvent): void {
    const a = this.action;
    if (!a) return;
    if (!event.buttons) return this.cancel();
    if (a.kind === 'pan') {
      const to = this.onScreen(event);
      const { x, y, z } = a.camera;
      return this.camera.set({ x: x + to.x - a.from.x, y: y + to.y - a.from.y, z });
    }
    const at = this.point(event);
    if (a.kind === 'move') {
      const [dx, dy] = [at.x - a.from.x, at.y - a.from.y];
      if (!a.moved && Math.hypot(dx, dy) * this.camera().z < DRAG_START) return;
      a.moved = true;
      this.change(shifted(a.board, this.selected(), dx, dy), a.key);
    }
    if (a.kind === 'size') this.resize(a, at);
    if (a.kind === 'select') {
      const box = boxFrom(a.from, at);
      this.marquee.set(box);
      this.marked.set(new Set([...a.keep, ...this.inside(box)]));
    }
    if (a.kind === 'draw')
      this.sketch.update((s) => ({
        points: [...(s?.points ?? []), [Math.round(at.x), Math.round(at.y)]],
      }));
    if (a.kind === 'arrow') this.sketch.set({ from: a.from, to: at });
  }

  /** O canto muda tudo junto, inclusive a letra. Os lados só mudam o espaço do texto */
  private resize(a: Action & { kind: 'size' }, at: Point): void {
    const { item, board, key } = a;
    const scale = item.scale ?? 1;
    const photo = item.type === 'foto';
    const w = item.w + at.x - a.from.x;
    if (a.handle === 'bottom')
      return this.setItem(item.id, { h: Math.max(40, a.h + at.y - a.from.y) }, key);
    if (a.handle === 'side') return this.setItem(item.id, { w: Math.max(90 * scale, w) }, key);
    // Segue o lado que o mouse puxou mais
    const grown = Math.max(w / item.w, (a.h + at.y - a.from.y) / a.h);
    const smallest = photo ? 40 / item.w : Math.max(60 / item.w, 0.3 / scale);
    const k = clamp(grown, smallest, photo ? 6000 / item.w : 12 / scale);
    const next: BoardItem = { ...item, w: item.w * k };
    if (!photo) next.scale = scale * k;
    if (item.h) next.h = item.h * k;
    this.change(
      {
        items: board.items.map((i) => (i.id === item.id ? next : i)),
        comments: board.comments.map((c) =>
          c.on === item.id ? { ...c, x: c.x * k, y: c.y * k } : c,
        ),
      },
      key,
    );
  }

  protected up(event: PointerEvent): void {
    const a = this.action;
    if (!a) return;
    const points = this.sketch()?.points;
    this.cancel();
    if (a.kind === 'move' && !a.moved) a.click();
    if (a.kind === 'draw' && points && points.length > 2)
      this.change({ strokes: [...this.board().strokes, { id: newId(), points }] });
    if (a.kind !== 'arrow') return;
    const at = this.point(event);
    const id = (event.target as Element).closest<HTMLElement>('[data-item]')?.dataset['item'];
    const same = id
      ? 'id' in a.from && a.from.id === id
      : !('id' in a.from) && Math.hypot(at.x - a.from.x, at.y - a.from.y) < 12;
    if (!same)
      this.change({
        arrows: [...this.board().arrows, { id: newId(), from: a.from, to: id ? { id } : at }],
      });
  }
  protected cancel(): void {
    this.action = null;
    this.sketch.set(null);
    this.marquee.set(null);
    this.panning.set(false);
  }
}

/** Muda a cor. A legenda acompanha enquanto for o nome sugerido */
function recolored(item: BoardItem, color: string): Partial<BoardItem> {
  // O cartão de cor precisa de uma cor de verdade
  if (item.type === 'cor' && color === 'transparent') return {};
  if (item.type !== 'cor' || item.text !== colorName(item.color!)) return { color };
  return { color, text: colorName(color) };
}
function toggled(list: string[] | undefined, value: string, on: boolean): string[] {
  const others = (list ?? []).filter((x) => x !== value);
  return on ? [...others, value] : others;
}
