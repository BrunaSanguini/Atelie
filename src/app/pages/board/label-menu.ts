import { Component, computed, input, output, signal } from '@angular/core';
import type { BoardItem, BoardLabel } from '../../../../shared/models';
import { count, fold, newId } from '../../core/text';
import { Icon } from '../../ui/icon';
import { isLightColor } from './colors';

const COLORS: [string, string][] = [
  ['Framboesa', '#A3195B'],
  ['Laranja', '#D9531E'],
  ['Mostarda', '#C98A12'],
  ['Verde', '#2F7D46'],
  ['Petróleo', '#1B7280'],
  ['Azul', '#2B5DB8'],
  ['Roxo', '#7440A8'],
  ['Marrom', '#7A5230'],
  ['Cinza', '#6A6A6A'],
  ['Rosa', '#E3B7BE'],
];

/** Etiquetas do quadro: procurar, criar, marcar nos selecionados, renomear, mudar a cor e excluir */
@Component({
  selector: 'app-label-menu',
  imports: [Icon],
  template: `
    <div class="search">
      <input
        #name
        class="field"
        aria-label="Nome da etiqueta"
        placeholder="Nome da etiqueta"
        [value]="query()"
        (input)="query.set(name.value); open.set('')"
        (keydown.enter)="enter()"
      />
      @if (query()) {
        <button
          type="button"
          class="icon-btn"
          aria-label="Limpar"
          (click)="query.set(''); name.focus()"
        >
          <app-icon name="close" [size]="13" />
        </button>
      }
    </div>
    @if (query().trim() && !exact()) {
      <button type="button" class="create" (click)="create()">
        <span>+</span>Criar etiqueta “{{ query().trim() }}”
      </button>
    }
    @if (found().length) {
      <h3>{{ group() }}</h3>
      <ul>
        @for (l of found(); track l.id) {
          <li [class.open]="open() === l.id">
            @if (renaming() === l.id) {
              <input
                #rename
                class="field"
                aria-label="Novo nome"
                [value]="l.name"
                (keydown.enter)="finish(l, rename.value)"
                (blur)="finish(l, rename.value)"
              />
            } @else {
              <label>
                <input
                  type="checkbox"
                  [checked]="state(l.id) === 'all'"
                  [indeterminate]="state(l.id) === 'some'"
                  (change)="toggled.emit({ id: l.id, on: $any($event.target).checked })"
                />
                <span class="chip" [style.background]="l.color" [class.dark]="light(l.color)">{{
                  l.name
                }}</span>
              </label>
            }
            <button
              type="button"
              class="icon-btn"
              [attr.aria-label]="'Opções de ' + l.name"
              [attr.aria-expanded]="open() === l.id"
              (click)="toggle(l.id)"
            >
              <app-icon name="more" [size]="18" [weight]="3" />
            </button>
            @if (open() === l.id) {
              <div class="options">
                <button type="button" (click)="startRename(l.id)">Renomear</button>
                <button
                  type="button"
                  [attr.aria-expanded]="coloring()"
                  (click)="coloring.set(!coloring())"
                >
                  Mudar cor
                </button>
                @if (coloring()) {
                  <div class="colors">
                    @for (c of colors; track c[1]) {
                      <button
                        type="button"
                        [style.background]="c[1]"
                        [class.on]="c[1] === l.color"
                        [attr.aria-label]="c[0]"
                        [title]="c[0]"
                        (click)="changed.emit({ id: l.id, patch: { color: c[1] } })"
                      ></button>
                    }
                  </div>
                }
                <button type="button" class="delete" (click)="open.set(''); removed.emit(l.id)">
                  Excluir
                </button>
                <p>
                  @if (uses(l.id); as n) {
                    Usada em
                    <button type="button" (click)="shown.emit(l.id)">
                      {{ cards(n) }}
                    </button>
                  } @else {
                    Ainda não foi usada
                  }
                </p>
              </div>
            }
          </li>
        }
      </ul>
    } @else {
      <p class="none">
        {{
          labels().length
            ? 'Nenhuma etiqueta com esse nome'
            : 'Crie etiquetas para separar o quadro por assunto'
        }}
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
      width: 270px;
    }
    .search {
      position: relative;
    }
    .search .icon-btn {
      position: absolute;
      right: 0;
      top: 0;
    }
    .search .field {
      padding-right: 38px;
    }
    .create {
      display: flex;
      gap: 10px;
      width: 100%;
      padding: 11px 10px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text);
      font: 600 14px/1.4 var(--font);
      text-align: left;
      overflow-wrap: anywhere;
    }
    .create:hover {
      background: var(--raised);
    }
    h3 {
      padding: 12px 8px 4px;
      font-size: 14px;
    }
    ul {
      /* As opções abrem embaixo da linha, e não ao lado, porque a lista tem rolagem */
      max-height: 300px;
      overflow-y: auto;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      padding-left: 8px;
      border-radius: 6px;
    }
    li:hover,
    .open {
      background: var(--raised);
    }
    li > label,
    li > .field {
      flex: 1;
      min-width: 0;
    }
    li > .field {
      height: 34px;
      margin: 3px 0;
    }
    label {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 40px;
      cursor: pointer;
    }
    .chip {
      padding: 3px 9px;
      border-radius: 5px;
      color: #fff;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .dark {
      color: var(--ink);
    }
    li > .icon-btn {
      height: 40px;
    }
    .options {
      flex-basis: 100%;
      margin: 0 8px 8px 0;
      border-top: 1px solid var(--field-line);
    }
    .options > button {
      display: block;
      width: 100%;
      min-height: 36px;
      padding: 0 4px;
      border: 0;
      background: transparent;
      color: var(--text);
      font: 400 14px var(--font);
      text-align: left;
    }
    .options > button:hover {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .options > .delete {
      color: #ff8a80;
    }
    .colors {
      display: grid;
      grid-template-columns: repeat(5, 30px);
      gap: 8px;
      padding: 4px;
    }
    .colors button {
      height: 30px;
      padding: 0;
      border: 1px solid #ffffff40;
      border-radius: 6px;
    }
    .colors .on {
      outline: 2px solid var(--text);
      outline-offset: 2px;
    }
    p {
      padding: 6px 4px 0;
      font-size: 13px;
      color: var(--muted);
    }
    p button {
      padding: 0;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-decoration: underline;
    }
    .none {
      padding: 14px 10px;
      font-size: 14px;
    }
  `,
})
export class LabelMenu {
  readonly labels = input.required<readonly BoardLabel[]>();
  /** Os cartões selecionados */
  readonly items = input.required<readonly BoardItem[]>();
  readonly all = input.required<readonly BoardItem[]>();
  readonly group = input.required<string>();
  readonly created = output<BoardLabel>();
  readonly toggled = output<{ id: string; on: boolean }>();
  readonly changed = output<{ id: string; patch: Partial<BoardLabel> }>();
  readonly removed = output<string>();
  /** Selecionar os cartões que usam a etiqueta */
  readonly shown = output<string>();

  protected readonly colors = COLORS;
  protected readonly light = isLightColor;
  protected readonly query = signal('');
  protected readonly open = signal('');
  protected readonly coloring = signal(false);
  protected readonly renaming = signal('');
  protected readonly found = computed(() => {
    const query = fold(this.query());
    return this.labels().filter((l) => fold(l.name).includes(query));
  });
  protected readonly exact = computed(() => {
    const query = fold(this.query());
    return this.labels().find((l) => fold(l.name) === query);
  });

  protected state(id: string): 'all' | 'some' | 'none' {
    const n = this.items().filter((i) => i.labels?.includes(id)).length;
    return !n ? 'none' : n === this.items().length ? 'all' : 'some';
  }
  protected uses(id: string): number {
    return this.all().filter((i) => i.labels?.includes(id)).length;
  }
  protected cards(n: number): string {
    return count(n, 'cartão', 'cartões');
  }
  protected toggle(id: string): void {
    this.coloring.set(false);
    this.open.update((x) => (x === id ? '' : id));
  }

  /** Enter marca a etiqueta que já existe ou cria uma nova */
  protected enter(): void {
    if (!this.query().trim()) return;
    const label = this.exact();
    if (!label) return this.create();
    this.toggled.emit({ id: label.id, on: this.state(label.id) !== 'all' });
    this.query.set('');
  }
  protected create(): void {
    const used = this.labels().map((l) => l.color);
    const color = COLORS.find((c) => !used.includes(c[1])) ?? COLORS[used.length % COLORS.length];
    this.created.emit({ id: newId(), name: this.query().trim(), color: color[1] });
    this.query.set('');
  }
  protected startRename(id: string): void {
    this.open.set('');
    this.renaming.set(id);
    setTimeout(() =>
      document.querySelector<HTMLInputElement>('app-label-menu li > .field')?.select(),
    );
  }
  protected finish(label: BoardLabel, name: string): void {
    // Enter tira o campo da tela, o que dispara o blur de novo
    if (this.renaming() !== label.id) return;
    this.renaming.set('');
    if (name.trim() && name.trim() !== label.name)
      this.changed.emit({ id: label.id, patch: { name: name.trim() } });
  }
}
