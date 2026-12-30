import {
  ApplicationRef,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { BoardItem, ListItem } from '../../../../shared/models';
import { newId } from '../../core/text';
import { Icon } from '../../ui/icon';

/** Lista do quadro: marcar, escrever, reordenar, apagar linhas e dar um título */
@Component({
  selector: 'app-board-list',
  imports: [Icon],
  // Ao trocar de posição a linha é recriada na tela, então o arrasto é ouvido no documento
  host: {
    '(pointerleave)': 'left()',
    '(document:pointermove)': 'drag($event)',
    '(document:pointerup)': "moving.set('')",
    '(document:pointercancel)': "moving.set('')",
  },
  template: `
    @if (item().title !== undefined) {
      <textarea
        class="bare title"
        data-field
        rows="1"
        aria-label="Título da lista"
        placeholder="Título"
        [value]="item().title"
        (input)="setTitle($any($event.target).value)"
        (keydown.enter)="$event.preventDefault(); focus(rows()[0].id, 0)"
      ></textarea>
    }
    <ul>
      @for (r of rows(); track r.id) {
        <li [attr.data-row]="r.id" [class.done]="r.done" [class.moving]="moving() === r.id">
          <input
            type="checkbox"
            [attr.aria-label]="r.text || 'Item sem texto'"
            [checked]="r.done"
            (change)="set(r.id, { done: $any($event.target).checked })"
          />
          <textarea
            class="bare"
            data-field
            rows="1"
            aria-label="Item da lista"
            placeholder="Novo item"
            [value]="r.text"
            (input)="write(r, $any($event.target))"
            (keydown.backspace)="join(r, $event)"
          ></textarea>
          <button type="button" aria-label="Apagar item" title="Apagar item" (click)="remove(r.id)">
            <app-icon name="trash" [size]="17" />
          </button>
          <button
            type="button"
            class="grip"
            [attr.aria-label]="'Mudar a posição de ' + (r.text || 'item sem texto')"
            title="Arraste para mudar a posição"
            (pointerdown)="grab(r.id, $event)"
            (keydown.arrowup)="step(r.id, -1, $event)"
            (keydown.arrowdown)="step(r.id, 1, $event)"
          >
            <app-icon name="grip" [size]="17" />
          </button>
        </li>
      }
    </ul>
    @if (asking()) {
      <p>
        Dar um título a esta lista?
        <button type="button" (click)="addTitle()">Sim</button>
        <button type="button" (click)="changed.emit({ patch: { noTitle: true } })">Não</button>
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    textarea {
      flex: 1;
      min-width: 0;
      width: 100%;
      field-sizing: content;
      resize: none;
      overflow: hidden;
      line-height: 1.4;
      pointer-events: var(--fields);
      user-select: text;
      outline: none;
    }
    .title {
      margin-bottom: 6px;
      font-size: 18px;
      font-weight: 700;
    }
    li {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      padding: 4px 0;
    }
    input {
      margin-top: 2px;
    }
    .done textarea {
      opacity: 0.55;
    }
    .moving {
      background: #8884;
    }
    li button {
      flex: none;
      display: flex;
      padding: 2px 1px;
      border: 0;
      background: transparent;
      color: var(--muted);
      opacity: 0;
    }
    li button:hover {
      color: var(--text);
    }
    li:hover button,
    li:focus-within button,
    .moving button {
      opacity: 1;
    }
    .grip {
      cursor: grab;
      touch-action: none;
    }
    .moving .grip {
      cursor: grabbing;
    }
    p {
      margin-top: 8px;
      font-size: 13px;
      color: var(--muted);
    }
    p button {
      margin-left: 6px;
      padding: 0;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    p button:hover {
      color: var(--text);
    }
  `,
})
export class BoardList {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly app = inject(ApplicationRef);
  readonly item = input.required<BoardItem>();
  /** `group` junta mudanças seguidas em um só Desfazer */
  readonly changed = output<{ patch: Partial<BoardItem>; group?: string }>();
  /** O conteúdo mudou de altura sem mudar os dados */
  readonly resized = output<void>();

  protected readonly rows = computed(() => listRows(this.item()));
  protected readonly moving = signal('');
  private readonly offered = signal(false);
  protected readonly asking = computed(() => {
    const i = this.item();
    return this.offered() && i.title === undefined && !i.noTitle && this.rows().some((r) => r.text);
  });
  private group = '';

  /** Tirar o mouse da lista é a hora de oferecer o título */
  protected left(): void {
    this.offered.set(true);
    this.app.tick();
    this.resized.emit();
  }

  private save(rows: ListItem[], group = '', title = this.item().title): void {
    const text = [title, ...rows.map((r) => r.text)].filter(Boolean).join('\n');
    this.changed.emit({ patch: { rows, title, text }, group });
  }
  protected set(id: string, patch: Partial<ListItem>, group = ''): void {
    this.save(
      this.rows().map((r) => (r.id === id ? { ...r, ...patch } : r)),
      group,
    );
  }
  protected setTitle(title: string): void {
    this.save(this.rows(), 'titulo', title.replace(/\n/g, ' '));
  }
  addTitle(): void {
    if (this.item().title === undefined) this.save(this.rows(), '', '');
    this.focusOn('.title', 0);
  }

  /** Enter ou colar várias linhas cria um item por linha */
  protected write(row: ListItem, field: HTMLTextAreaElement): void {
    const [first, ...others] = field.value.split('\n');
    if (!others.length) return this.set(row.id, { text: first }, row.id);
    const added = others.map((text) => ({ id: newId(), text, done: false }));
    this.save(
      this.rows().flatMap((r) => (r.id === row.id ? [{ ...r, text: first }, ...added] : [r])),
    );
    // O campo já mostra as linhas todas; se o texto não mudou, o Angular não o reescreve
    field.value = first;
    this.focus(added.at(-1)!.id, others.length > 1 ? others.at(-1)!.length : 0);
  }
  /** Apagar no começo da linha junta com a de cima */
  protected join(row: ListItem, event: Event): void {
    const field = event.target as HTMLTextAreaElement;
    const above = this.rows()[this.rows().indexOf(row) - 1];
    if (!above || field.selectionStart || field.selectionEnd) return;
    event.preventDefault();
    this.save(
      this.rows()
        .filter((r) => r.id !== row.id)
        .map((r) => (r.id === above.id ? { ...r, text: r.text + row.text } : r)),
    );
    this.focus(above.id, above.text.length);
  }
  protected remove(id: string): void {
    const rows = this.rows().filter((r) => r.id !== id);
    this.save(rows.length ? rows : [{ id: newId(), text: '', done: false }]);
  }

  // ---------------------------------------------------------------- posição

  protected grab(id: string, event: PointerEvent): void {
    if (event.button) return;
    this.moving.set(id);
    this.group = newId();
  }
  protected drag(event: PointerEvent): void {
    const id = this.moving();
    if (!id) return;
    const others = [...this.el.querySelectorAll<HTMLElement>('[data-row]')].filter(
      (el) => el.dataset['row'] !== id,
    );
    const middle = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return r.top + r.height / 2;
    };
    this.place(id, others.filter((el) => middle(el) < event.clientY).length, this.group);
  }
  protected step(id: string, by: number, event: Event): void {
    event.preventDefault();
    const at = this.rows().findIndex((r) => r.id === id);
    this.place(id, Math.max(0, at + by));
    this.focusOn(`[data-row="${CSS.escape(id)}"] .grip`);
  }
  private place(id: string, index: number, group = ''): void {
    const rows = this.rows();
    const row = rows.find((r) => r.id === id)!;
    const next = rows.filter((r) => r !== row);
    next.splice(index, 0, row);
    if (next.some((r, i) => r !== rows[i])) this.save(next, group);
  }

  protected focus(row: string, caret: number): void {
    this.focusOn(`[data-row="${CSS.escape(row)}"] textarea`, caret);
  }
  /** Desenha a mudança na hora: quem digita rápido já escreve na linha nova */
  private focusOn(selector: string, caret?: number): void {
    this.app.tick();
    const field = this.el.querySelector<HTMLTextAreaElement>(selector);
    field?.focus();
    if (caret !== undefined) field?.setSelectionRange(caret, caret);
  }
}

/** Listas antigas guardavam um item por linha de texto */
function listRows(item: BoardItem): ListItem[] {
  return (
    item.rows ??
    item.text.split('\n').map((text, i) => ({ id: `${item.id}-${i}`, text, done: false }))
  );
}
