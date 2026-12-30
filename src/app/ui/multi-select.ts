import {
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { fold } from '../core/text';
import { Icon } from './icon';

export interface Choice {
  value: string;
  /** Texto menor ao lado, como o tamanho em outra medida */
  hint: string;
}

/** Os valores ficam em um texto só, para a busca e o Assistente lerem como qualquer outro campo */
export function splitValues(value: string): string[] {
  return value
    .split(';')
    .map((v) => v.trim())
    .filter(Boolean);
}

/** Escolha de vários valores, da lista ou escritos na hora */
@Component({
  selector: 'app-multi-select',
  imports: [Icon],
  host: {
    '(document:pointerdown)': 'outside($event)',
    '(focusout)': 'left($event)',
    '(keydown.escape)': 'open.set(false)',
  },
  template: `
    <div class="field box" (click)="focus()">
      @for (v of values(); track v) {
        <span class="value"
          >{{ v
          }}<button type="button" [attr.aria-label]="'Tirar ' + v" (click)="toggle(v)">
            <app-icon name="close" [size]="11" [weight]="2.5" /></button
        ></span>
      }
      <input
        #text
        [attr.aria-label]="label()"
        [attr.aria-expanded]="open()"
        [placeholder]="values().length ? 'Mais um' : placeholder()"
        [value]="query()"
        (focus)="open.set(true)"
        (input)="query.set(text.value); open.set(true)"
        (keydown.enter)="enter($event)"
        (keydown.backspace)="back()"
      />
    </div>
    @if (open() && (shown().length || typed())) {
      <div class="menu">
        @for (c of shown(); track c.value) {
          <label>
            <input
              type="checkbox"
              [checked]="values().includes(c.value)"
              (change)="toggle(c.value)"
            />
            <span>{{ c.value }}</span>
            <span class="small muted">{{ c.hint }}</span>
          </label>
        }
        @if (typed(); as t) {
          <button type="button" (click)="toggle(t); focus()">Adicionar “{{ t }}”</button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      min-width: 0;
    }
    .box {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
      height: auto;
      min-height: 44px;
      padding: 5px 8px;
      cursor: text;
    }
    .box:focus-within {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }
    .box input {
      flex: 1;
      min-width: 74px;
      height: 30px;
      padding: 0 2px;
      border: 0;
      outline: none;
      background: transparent;
      color: var(--text);
      font: 400 15px var(--font);
    }
    .value {
      display: inline-flex;
      align-items: center;
      max-width: 100%;
      min-height: 30px;
      padding-left: 9px;
      border-radius: 5px;
      background: var(--raised);
      color: var(--text);
      font-size: 14px;
      overflow-wrap: anywhere;
    }
    .value button {
      display: flex;
      align-items: center;
      align-self: stretch;
      padding: 0 8px;
      border: 0;
      background: transparent;
      color: var(--muted);
    }
    .value button:hover {
      color: var(--text);
    }
    .menu {
      position: absolute;
      z-index: 15;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      min-width: 210px;
      max-height: 264px;
      padding: 6px;
      overflow-y: auto;
      border: 1px solid var(--field-line);
      border-radius: 8px;
      background: var(--panel);
      box-shadow: 0 6px 20px #00000099;
      font-size: 15px;
      color: var(--text);
    }
    .menu label {
      display: flex;
      align-items: center;
      gap: 9px;
      min-height: 38px;
      padding: 0 8px;
      border-radius: 6px;
      cursor: pointer;
    }
    .menu label:hover,
    .menu button:hover {
      background: var(--raised);
    }
    .menu .small {
      margin-left: auto;
      text-align: right;
    }
    .menu button {
      width: 100%;
      min-height: 38px;
      padding: 0 8px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--accent);
      font: 400 15px var(--font);
      text-align: left;
    }
  `,
})
export class MultiSelect {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly text = viewChild.required<ElementRef<HTMLInputElement>>('text');
  readonly value = input.required<string>();
  readonly choices = input.required<readonly Choice[]>();
  readonly label = input.required<string>();
  readonly placeholder = input('');
  /** Ordena e uniformiza o que foi escrito: "4" ou "4mm" viram "4 mm" */
  readonly normalize = input<(value: string) => string>((v) => v);
  readonly changed = output<string>();

  protected readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly values = computed(() => splitValues(this.value()));
  protected readonly shown = computed(() => {
    const query = fold(this.query()).replace('.', ',');
    return this.choices().filter((c) => fold(c.value).startsWith(query));
  });
  /** O que foi escrito e ainda não está na lista nem escolhido */
  protected readonly typed = computed(() => {
    const value = this.typedValue();
    const known = [...this.choices().map((c) => c.value), ...this.values()];
    return known.includes(value) ? '' : value;
  });
  private typedValue(): string {
    const text = this.query().replace(/;/g, ' ').trim();
    return text && this.normalize()(text);
  }

  protected toggle(value: string): void {
    const old = this.values();
    const next = old.includes(value) ? old.filter((v) => v !== value) : [...old, value];
    // Na ordem do tamanho, e não na dos cliques
    next.sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
    this.clear();
    this.changed.emit(next.join('; '));
  }
  protected enter(event: Event): void {
    event.preventDefault();
    const value = this.typedValue();
    if (value && !this.values().includes(value)) this.toggle(value);
    else this.clear();
  }
  /** Apagar com o campo vazio tira o último */
  protected back(): void {
    const last = this.values().at(-1);
    if (!this.query() && last) this.toggle(last);
  }
  protected focus(): void {
    this.text().nativeElement.focus();
  }
  protected outside(event: Event): void {
    if (!this.el.contains(event.target as Node)) this.close();
  }
  protected left(event: FocusEvent): void {
    // Sem destino, o foco só saiu da janela ou foi para um texto do próprio menu
    if (event.relatedTarget && !this.el.contains(event.relatedTarget as Node)) this.close();
  }
  private close(): void {
    this.open.set(false);
    // Escrever o tamanho e ir para outro campo também vale
    const value = this.typedValue();
    if (value && !this.values().includes(value)) this.toggle(value);
    else this.clear();
  }
  /** Limpa o campo na hora: quem digita rápido já está escrevendo o próximo */
  private clear(): void {
    this.query.set('');
    this.text().nativeElement.value = '';
  }
}
