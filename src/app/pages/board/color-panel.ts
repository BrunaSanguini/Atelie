import { Component, computed, input, output, signal } from '@angular/core';
import type { BoardItem } from '../../../../shared/models';
import { CRAFT_COLORS } from '../../core/catalog';
import { Icon } from '../../ui/icon';
import { ColorPicker } from './color-picker';

type Part = 'color' | 'strip';

const STRONG: [string, string][] = [
  ['Grafite', '#2A2A2A'],
  ['Cinza', '#8A8A8A'],
  ['Turquesa', '#5FDCC4'],
  ['Verde-vivo', '#7ED957'],
  ['Cobre', '#D9895B'],
  ['Amarelo', '#FFD54A'],
  ['Laranja', '#FF9142'],
  ['Vermelho', '#FF5757'],
  ['Pink', '#FF6FD0'],
  ['Roxo', '#A970FF'],
  ['Azul-claro', '#4DB8FF'],
  ['Azul-vivo', '#5B84FF'],
];
const SOFT: [string, string][] = [...CRAFT_COLORS, ['Branco', '#F2F2F2'], ['Café', '#7A5A2C']];
const KNOWN = new Set([...STRONG, ...SOFT].map(([, hex]) => hex.toUpperCase()));
const HEX = /^#[0-9a-f]{6}$/i;
/** Quantas cores do quadro mostrar */
const RECENT = 10;

/** Cor do fundo e da faixa de cima dos itens selecionados */
@Component({
  selector: 'app-color-panel',
  imports: [Icon, ColorPicker],
  template: `
    @if (canStrip()) {
      <div class="parts">
        <button
          type="button"
          [class.on]="part() === 'color'"
          [attr.aria-pressed]="part() === 'color'"
          (click)="chosen.set('color')"
        >
          <span class="mini full"></span>Fundo
        </button>
        <button
          type="button"
          [class.on]="part() === 'strip'"
          [attr.aria-pressed]="part() === 'strip'"
          (click)="chosen.set('strip')"
        >
          <span class="mini"></span>Faixa
        </button>
      </div>
    }
    @if (custom()) {
      <app-color-picker [value]="start()" (picked)="emit($event, true)" />
      <button type="button" class="more" (click)="custom.set(false)">
        <app-icon name="back" [size]="16" />Ver as cores prontas
      </button>
    } @else {
      @for (group of groups(); track group.name) {
        <div class="swatches" role="group" [attr.aria-label]="group.name">
          @if ($first && part() === 'strip') {
            <button
              type="button"
              class="none"
              aria-label="Sem faixa"
              title="Sem faixa"
              [class.on]="!current()"
              (click)="emit('')"
            ></button>
          }
          @for (c of group.colors; track c[1]) {
            <button
              type="button"
              [class.top]="part() === 'strip'"
              [style.--color]="c[1]"
              [class.on]="current().toUpperCase() === c[1].toUpperCase()"
              [attr.aria-label]="c[0]"
              [attr.aria-pressed]="current().toUpperCase() === c[1].toUpperCase()"
              [title]="c[0]"
              (click)="emit(c[1])"
            ></button>
          }
          @if ($first && part() === 'color') {
            <button
              type="button"
              class="clear"
              aria-label="Transparente"
              title="Transparente"
              [class.on]="current() === 'transparent'"
              (click)="emit('transparent')"
            ></button>
          }
        </div>
      }
      <button type="button" class="more" (click)="custom.set(true)">
        <span class="wheel"></span>Outra cor
      </button>
    }
  `,
  styles: `
    :host {
      display: block;
      width: 236px;
    }
    .parts {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      margin-bottom: 8px;
    }
    .parts button {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      padding: 10px 0 8px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--muted);
      font: 600 13px var(--font);
    }
    .parts button:hover {
      color: var(--text);
    }
    .parts .on {
      background: var(--raised);
      color: var(--text);
    }
    .mini {
      width: 22px;
      height: 17px;
      border: 1.5px solid currentColor;
      border-top-width: 5px;
      border-radius: 2px;
    }
    .full {
      background: currentColor;
    }
    .swatches {
      display: grid;
      grid-template-columns: repeat(5, 32px);
      justify-content: space-between;
      gap: 9px 0;
      padding: 11px 6px;
      border-bottom: 1px solid var(--field-line);
    }
    .swatches button {
      height: 26px;
      padding: 0;
      border: 1px solid #ffffff40;
      border-radius: 4px;
      background: var(--color);
    }
    .swatches .top {
      background: linear-gradient(var(--color) 7px, transparent 7px);
    }
    .swatches .on {
      outline: 2px solid var(--text);
      outline-offset: 2px;
    }
    .swatches .none {
      background: linear-gradient(
        to top right,
        transparent calc(50% - 1px),
        #ff5757 calc(50% - 1px) calc(50% + 1px),
        transparent calc(50% + 1px)
      );
    }
    .swatches .clear {
      background: repeating-conic-gradient(#666 0 25%, #333 0 50%) 0 0 / 8px 8px;
    }
    .more {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 9px;
      width: 100%;
      min-height: 40px;
      margin-top: 10px;
      border: 1px solid var(--field-line);
      border-radius: 6px;
      background: transparent;
      color: var(--text);
      font: 500 14px var(--font);
    }
    .more:hover {
      background: var(--raised);
    }
    .wheel {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
    }
  `,
})
export class ColorPanel {
  readonly items = input.required<readonly BoardItem[]>();
  /** Todos os itens do quadro, de onde saem as cores já usadas */
  readonly all = input.required<readonly BoardItem[]>();
  readonly canStrip = input(false);
  readonly picked = output<{ patch: Partial<BoardItem>; group?: string }>();

  protected readonly chosen = signal<Part>('color');
  protected readonly part = computed<Part>(() => (this.canStrip() ? this.chosen() : 'color'));
  protected readonly custom = signal(false);
  protected readonly current = computed(() => {
    const part = this.part();
    return this.items().find((i) => i[part])?.[part] ?? '';
  });
  /** De onde a escolha livre começa */
  protected readonly start = computed(() =>
    HEX.test(this.current()) ? this.current() : this.part() === 'strip' ? '#FF6FD0' : '#7A5A2C',
  );
  protected readonly groups = computed(() => {
    const used = this.all()
      .flatMap((i) => [i.color, i.strip, ...(i.colors ?? [])])
      .filter((c): c is string => !!c && HEX.test(c))
      .map((c) => c.toUpperCase())
      .filter((c) => !KNOWN.has(c));
    const recent = [...new Set(used.reverse())].slice(0, RECENT);
    return [
      { name: 'Cores fortes', colors: STRONG },
      { name: 'Cores suaves', colors: SOFT },
      { name: 'Cores deste quadro', colors: recent.map((c): [string, string] => [c, c]) },
    ].filter((g) => g.colors.length);
  });

  protected emit(color: string, dragging = false): void {
    const group = dragging ? this.part() : '';
    this.picked.emit({ patch: { [this.part()]: color || undefined }, group });
  }
}
