import {
  Component,
  ElementRef,
  Injectable,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { Search, SearchRow } from '../core/search';
import { Icon } from './icon';

/** Abre a busca de qualquer tela */
@Injectable({ providedIn: 'root' })
export class SearchState {
  readonly open = signal(false);
  readonly craft = signal<string | undefined>(undefined);
  show(craft?: string): void {
    this.craft.set(craft);
    this.open.set(true);
  }
}

const PAGE = 5;

@Component({
  selector: 'app-search-dialog',
  imports: [Icon],
  host: { '(document:keydown)': 'shortcut($event)' },
  template: `
    <dialog
      #dialog
      aria-label="Busca geral"
      (close)="state.open.set(false)"
      (click)="outside($event)"
    >
      @if (state.open()) {
        <div class="box" (keydown)="key($event)">
          <div class="top">
            <input
              #field
              type="text"
              [value]="query()"
              (input)="type($any($event.target).value)"
              aria-label="Buscar em tudo"
              placeholder="Buscar projetos, materiais, listas e quadros"
              autocomplete="off"
            />
            <button
              type="button"
              class="icon-btn"
              aria-label="Fechar busca"
              (click)="dialog.close()"
            >
              <app-icon name="close" [size]="18" />
            </button>
          </div>
          <div class="results">
            @if (note()) {
              <p role="status">{{ note() }}</p>
            }
            @for (g of groups(); track g.title) {
              <section>
                <h2>{{ g.title }}</h2>
                @for (r of g.rows; track $index) {
                  <button
                    type="button"
                    class="result"
                    [class.on]="r.index === at()"
                    [attr.data-result]="r.index"
                    (click)="go(r.row)"
                  >
                    <span class="dye" [style.background]="r.row.color"></span>
                    <span class="text"
                      ><strong>{{ r.row.title }}</strong
                      ><small>{{ r.row.sub }}</small></span
                    >
                  </button>
                }
                @if (g.more) {
                  <button type="button" class="link" (click)="expand(g.id)">
                    Mostrar mais {{ g.more }}
                  </button>
                }
              </section>
            }
          </div>
        </div>
      }
    </dialog>
  `,
  styles: `
    dialog {
      width: min(640px, 92vw);
      max-height: 82vh;
      margin: 72px auto auto;
      padding: 0;
      border: 1px solid #3a3a3a;
      border-radius: 8px;
      background: var(--card);
      color: var(--text);
      box-shadow: 0 12px 40px #00000080;
      overflow: hidden;
    }
    dialog::backdrop {
      background: #000000a6;
    }
    .box {
      display: flex;
      flex-direction: column;
      max-height: 82vh;
    }
    .top {
      flex: none;
      display: flex;
      align-items: center;
      padding-right: 6px;
      border-bottom: 1px solid #3a3a3a;
    }
    input {
      flex: 1;
      min-width: 0;
      height: 56px;
      padding: 0 16px;
      border: 0;
      outline: none;
      background: transparent;
      color: var(--text);
      font: 400 17px var(--font);
    }
    .results {
      min-height: 0;
      overflow-y: auto;
      padding: 6px 0 8px;
    }
    p {
      padding: 14px 16px;
      color: var(--muted);
    }
    h2 {
      padding: 12px 16px 6px;
      font-size: 13px;
      font-weight: 500;
      color: var(--muted);
    }
    .result {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-height: 48px;
      padding: 6px 16px;
      border: 0;
      background: transparent;
      color: var(--text);
      font: inherit;
      text-align: left;
    }
    .result:hover {
      background: #333;
    }
    .result.on {
      background: var(--raised);
    }
    .result:focus-visible {
      outline-offset: -2px;
    }
    .text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .text > * {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    strong {
      font-weight: 500;
    }
    small {
      font-size: 13px;
      color: var(--muted);
    }
    .link {
      min-height: 40px;
      padding-left: 38px;
      text-decoration: none;
    }
  `,
})
export class SearchDialog {
  protected readonly state = inject(SearchState);
  private readonly search = inject(Search);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  protected readonly query = signal('');
  protected readonly at = signal(0);
  private readonly expanded = signal<string[]>([]);

  protected readonly found = computed(() => {
    if (!this.state.open()) return [];
    return this.query().trim() ? this.search.find(this.query()) : this.search.doing();
  });
  protected readonly groups = computed(() => {
    const typed = !!this.query().trim();
    const all = typed
      ? [
          ...this.found(),
          { title: 'Consulta', rows: [this.search.reference(this.query(), this.state.craft())] },
        ]
      : this.found();
    let index = 0;
    return all.map((g) => {
      const rows = this.expanded().includes(g.title) ? g.rows : g.rows.slice(0, PAGE);
      return {
        id: g.title,
        title: typed && g.title !== 'Consulta' ? `${g.title} ${g.rows.length}` : g.title,
        more: g.rows.length - rows.length,
        rows: rows.map((row) => ({ row, index: index++ })),
      };
    });
  });
  protected readonly note = computed(() =>
    this.found().length
      ? ''
      : this.query().trim()
        ? 'Nada encontrado em projetos, materiais, listas e quadros.'
        : 'Escreva para buscar em tudo.',
  );

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.state.open() && !dialog.open) {
        this.query.set('');
        this.at.set(0);
        this.expanded.set([]);
        dialog.showModal();
      }
    });
    effect(() => this.field()?.nativeElement.focus());
  }

  protected shortcut(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
    event.preventDefault();
    if (this.state.open()) this.dialog().nativeElement.close();
    else this.state.show(this.router.url.match(/^\/a\/([^/?]+)/)?.[1]);
  }

  protected type(query: string): void {
    this.query.set(query);
    this.at.set(0);
    this.expanded.set([]);
  }

  protected expand(id: string): void {
    this.expanded.update((all) => [...all, id]);
    this.field()?.nativeElement.focus();
  }

  protected key(event: KeyboardEvent): void {
    const rows = this.groups().flatMap((g) => g.rows);
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step && rows.length) {
      event.preventDefault();
      this.at.set((this.at() + step + rows.length) % rows.length);
      setTimeout(() =>
        document
          .querySelector(`[data-result="${this.at()}"]`)
          ?.scrollIntoView({ block: 'nearest' }),
      );
    } else if (
      event.key === 'Enter' &&
      event.target === this.field()?.nativeElement &&
      rows[this.at()]
    ) {
      event.preventDefault();
      this.go(rows[this.at()].row);
    }
  }

  protected outside(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.dialog().nativeElement.close();
  }

  protected go(row: SearchRow): void {
    this.dialog().nativeElement.close();
    // `v` muda sempre, para destacar de novo o mesmo item
    void this.router.navigate(row.link, {
      queryParams: row.query && { ...row.query, v: Date.now() },
    });
  }
}
