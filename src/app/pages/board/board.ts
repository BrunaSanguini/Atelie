import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { ArrowEnd, Board, BoardItem, BoardItemType } from '../../../../shared/models';
import { IconName } from '../../core/catalog';
import { spotlight } from '../../core/spotlight';
import { Store, photoUrl } from '../../core/store';
import { newId } from '../../core/text';
import { imagesOf, pickedFiles } from '../../ui/files';
import { Icon } from '../../ui/icon';
import { Select } from '../../ui/select';
import { Shell } from '../../ui/shell';
import { Tabs } from '../../ui/tabs';

type Tool = 'Mover' | 'Seta' | 'Traço' | 'Comentário' | 'Apagar';
interface Point {
  x: number;
  y: number;
}
interface Box extends Point {
  w: number;
  h: number;
}
type Action =
  | { kind: 'move'; id: string; dx: number; dy: number; key: string }
  | { kind: 'size'; id: string; startX: number; w: number; key: string }
  | { kind: 'draw' }
  | { kind: 'arrow'; from: ArrowEnd };

const TOOLS: { name: Tool; icon: IconName; hint: string }[] = [
  { name: 'Mover', icon: 'pointer', hint: '' },
  { name: 'Seta', icon: 'arrow', hint: 'Arraste de um item até outro' },
  { name: 'Traço', icon: 'stroke', hint: 'Desenhe por cima de qualquer coisa' },
  { name: 'Comentário', icon: 'chat', hint: 'Clique onde quer comentar' },
  { name: 'Apagar', icon: 'trash', hint: 'Clique no que quer apagar' },
];
const ADD: { label: string; type: BoardItemType; icon: IconName }[] = [
  { label: 'Nota', type: 'nota', icon: 'note' },
  { label: 'Link', type: 'link', icon: 'link' },
  { label: 'Lista', type: 'lista', icon: 'list' },
  { label: 'Receita', type: 'receita', icon: 'recipe' },
  { label: 'Cores', type: 'cores', icon: 'boxes' },
];

/** Quadro livre: fotos, notas, setas, traços e comentários */
@Component({
  selector: 'app-board',
  imports: [Shell, Tabs, Select, Icon, RouterLink],
  host: { '(document:paste)': 'paste($event)' },
  templateUrl: './board.html',
  styleUrls: ['./board.css', '../../ui/tool.css'],
})
export class BoardPage {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly area = viewChild<ElementRef<HTMLElement>>('area');
  readonly craft = input.required<string>();
  readonly item = input<string>();
  readonly v = input<string>();

  protected readonly tools = TOOLS;
  protected readonly add = ADD;
  protected readonly photoUrl = photoUrl;
  protected readonly tool = signal<Tool>('Mover');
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

  private readonly heights = signal<Record<string, number>>({});
  private readonly sketch = signal<{
    points?: [number, number][];
    from?: ArrowEnd;
    to?: ArrowEnd;
  } | null>(null);
  private action: Action | null = null;

  constructor() {
    effect(() => {
      this.v();
      const id = this.item();
      if (id) spotlight(`[data-id="${CSS.escape(id)}"]`);
    });
    // As setas precisam da altura de cada item
    afterRenderEffect(() => {
      this.board();
      this.measure();
    });
  }

  protected measure(): void {
    const found: Record<string, number> = {};
    this.area()
      ?.nativeElement.querySelectorAll<HTMLElement>('[data-item]')
      .forEach((el) => (found[el.dataset['item']!] = el.offsetHeight));
    const old = this.heights();
    const keys = Object.keys(found);
    if (keys.length !== Object.keys(old).length || keys.some((k) => found[k] !== old[k]))
      this.heights.set(found);
  }

  // ---------------------------------------------------------------- desenho

  protected readonly arrows = computed(() => {
    const all = this.board().arrows.map((a) => ({ id: a.id, d: this.arrowPath(a.from, a.to) }));
    const sketch = this.sketch();
    if (sketch?.from && sketch.to)
      all.push({ id: 'rascunho', d: this.arrowPath(sketch.from, sketch.to) });
    return all.filter((a) => a.d);
  });
  protected readonly strokes = computed(() => {
    const all = this.board().strokes.map((s) => ({ id: s.id, d: line(s.points) }));
    const points = this.sketch()?.points;
    if (points && points.length > 1) all.push({ id: 'rascunho', d: line(points) });
    return all;
  });
  protected readonly comments = computed(() =>
    this.board().comments.map((c) => {
      const on = this.board().items.find((i) => i.id === c.on);
      return { ...c, x: c.x + (on?.x ?? 0), y: c.y + (on?.y ?? 0) };
    }),
  );

  private box(end: ArrowEnd): Box | null {
    if (!('id' in end)) return { ...end, w: 0, h: 0 };
    const item = this.board().items.find((i) => i.id === end.id);
    return item ? { x: item.x, y: item.y, w: item.w, h: this.heights()[item.id] ?? 120 } : null;
  }
  private arrowPath(from: ArrowEnd, to: ArrowEnd): string {
    const [a, b] = [this.box(from), this.box(to)];
    if (!a || !b) return '';
    const center = (r: Box) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
    const [ca, cb] = [center(a), center(b)];
    const p = edge(a, ca, cb);
    const q = edge(b, cb, ca);
    const [dx, dy] = [q.x - p.x, q.y - p.y];
    const bend = { x: (p.x + q.x) / 2 - dy * 0.12, y: (p.y + q.y) / 2 + dx * 0.12 };
    const angle = Math.atan2(q.y - bend.y, q.x - bend.x);
    const tip = (turn: number) =>
      `${q.x - 12 * Math.cos(angle + turn)} ${q.y - 12 * Math.sin(angle + turn)}`;
    return `M${p.x} ${p.y}Q${bend.x} ${bend.y} ${q.x} ${q.y}M${tip(0.5)}L${q.x} ${q.y}L${tip(-0.5)}`;
  }

  // ---------------------------------------------------------------- mudanças

  private edit(patch: Partial<Board>, group = ''): void {
    this.store.updateBoard(this.craft(), patch, group);
  }
  protected setItem(id: string, patch: Partial<BoardItem>, group = ''): void {
    this.edit(
      { items: this.board().items.map((i) => (i.id === id ? { ...i, ...patch } : i)) },
      group,
    );
  }
  protected setComment(id: string, patch: { text?: string; open?: boolean }): void {
    this.edit(
      { comments: this.board().comments.map((c) => (c.id === id ? { ...c, ...patch } : c)) },
      `comentario:${id}`,
    );
  }
  protected addItem(type: BoardItemType, extra: Partial<BoardItem> = {}, at = this.center()): void {
    const step = (this.board().items.length % 6) * 24;
    const colors = type === 'cores' ? ['#E3B7BE', '#E2C68A', '#BCD0A6', '#B1BFDB'] : undefined;
    this.edit({
      items: [
        ...this.board().items,
        {
          id: newId(),
          type,
          x: Math.max(0, at.x + step),
          y: Math.max(0, at.y + step),
          w: type === 'foto' ? 260 : 230,
          text: '',
          url: '',
          photo: null,
          colors,
          ...extra,
        },
      ],
    });
    this.tool.set('Mover');
  }
  protected pickFiles(event: Event): void {
    void this.addPhotos(pickedFiles(event));
  }
  protected async addPhotos(files: File[], at?: Point): Promise<void> {
    for (const file of files.filter((f) => f.type.startsWith('image/')))
      this.addItem('foto', { photo: (await this.store.addFile(file)).id }, at);
  }
  protected paste(event: ClipboardEvent): void {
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
    this.tool.set('Mover');
    void this.router.navigate(['/a', id, 'quadro']);
  }

  // ---------------------------------------------------------------- ponteiro

  private point(event: MouseEvent): Point {
    const r = this.area()!.nativeElement.getBoundingClientRect();
    return { x: event.clientX - r.left, y: event.clientY - r.top };
  }
  private center(): Point {
    const view = this.area()!.nativeElement.parentElement!;
    return {
      x: view.scrollLeft + view.clientWidth / 2 - 130,
      y: view.scrollTop + view.clientHeight / 2 - 100,
    };
  }

  protected down(event: PointerEvent): void {
    if (event.button) return;
    const target = event.target as Element;
    const at = this.point(event);
    const id = target.closest<HTMLElement>('[data-item]')?.dataset['item'];
    const comment = target.closest<HTMLElement>('[data-comment]')?.dataset['comment'];
    const item = this.board().items.find((i) => i.id === id);
    const b = this.board();

    if (this.tool() === 'Apagar') {
      event.preventDefault();
      const lineId = target.closest('[data-line]')?.getAttribute('data-line');
      if (comment) this.edit({ comments: b.comments.filter((c) => c.id !== comment) });
      else if (lineId)
        this.edit({
          arrows: b.arrows.filter((a) => a.id !== lineId),
          strokes: b.strokes.filter((s) => s.id !== lineId),
        });
      else if (id) {
        const touches = (e: ArrowEnd) => 'id' in e && e.id === id;
        this.edit({
          items: b.items.filter((i) => i.id !== id),
          arrows: b.arrows.filter((a) => !touches(a.from) && !touches(a.to)),
          comments: b.comments.filter((c) => c.on !== id),
        });
      }
      return;
    }
    if (comment) return;
    if (this.tool() === 'Comentário') {
      event.preventDefault();
      const newComment = newId();
      this.edit(
        {
          comments: [
            ...b.comments,
            {
              id: newComment,
              on: id ?? null,
              x: at.x - (item?.x ?? 0),
              y: at.y - (item?.y ?? 0),
              text: '',
              open: true,
            },
          ],
        },
        `comentario:${newComment}`,
      );
      this.tool.set('Mover');
      setTimeout(() =>
        this.area()
          ?.nativeElement.querySelector<HTMLElement>(`[data-comment="${newComment}"] textarea`)
          ?.focus(),
      );
      return;
    }
    if (this.tool() === 'Traço') {
      this.action = { kind: 'draw' };
      this.sketch.set({ points: [[at.x, at.y]] });
    } else if (this.tool() === 'Seta') {
      event.preventDefault();
      this.action = { kind: 'arrow', from: id ? { id } : at };
    } else if (item && !target.closest('a, input, textarea, button, select')) {
      const key = newId();
      this.action = target.closest('[data-size]')
        ? { kind: 'size', id: item.id, startX: at.x, w: item.w, key }
        : { kind: 'move', id: item.id, dx: at.x - item.x, dy: at.y - item.y, key };
    }
  }

  protected move(event: PointerEvent): void {
    const a = this.action;
    if (!a) return;
    if (!event.buttons) return this.cancel();
    const at = this.point(event);
    if (a.kind === 'move')
      this.setItem(a.id, { x: Math.max(0, at.x - a.dx), y: Math.max(0, at.y - a.dy) }, a.key);
    if (a.kind === 'size') this.setItem(a.id, { w: Math.max(90, a.w + at.x - a.startX) }, a.key);
    if (a.kind === 'draw')
      this.sketch.update((s) => ({
        points: [...(s?.points ?? []), [Math.round(at.x), Math.round(at.y)]],
      }));
    if (a.kind === 'arrow') this.sketch.set({ from: a.from, to: at });
  }

  protected up(event: PointerEvent): void {
    const a = this.action;
    const points = this.sketch()?.points;
    this.cancel();
    if (a?.kind === 'draw' && points && points.length > 2)
      this.edit({ strokes: [...this.board().strokes, { id: newId(), points }] });
    if (a?.kind !== 'arrow') return;
    const at = this.point(event);
    const id = (event.target as Element).closest<HTMLElement>('[data-item]')?.dataset['item'];
    const same = id
      ? 'id' in a.from && a.from.id === id
      : !('id' in a.from) && Math.hypot(at.x - a.from.x, at.y - a.from.y) < 12;
    if (!same)
      this.edit({
        arrows: [...this.board().arrows, { id: newId(), from: a.from, to: id ? { id } : at }],
      });
  }
  protected cancel(): void {
    this.action = null;
    this.sketch.set(null);
  }
}

function line(points: [number, number][]): string {
  return 'M' + points.map((p) => p.join(' ')).join('L');
}
/** Ponto em que a seta encosta na borda da caixa, com uma folga */
function edge(box: Box, from: Point, to: Point): Point {
  if (!box.w) return from;
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const k = Math.min(
    (box.w / 2 + 8) / (Math.abs(dx) || 0.001),
    (box.h / 2 + 8) / (Math.abs(dy) || 0.001),
    1,
  );
  return { x: from.x + dx * k, y: from.y + dy * k };
}
