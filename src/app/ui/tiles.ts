import { Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Craft, IconName } from '../core/catalog';
import { Store } from '../core/store';
import { CraftIcon } from './craft-icon';
import { Icon } from './icon';

export interface Tile {
  id: string;
  label: string;
  sub: string;
  link: string[];
  query?: Record<string, string>;
  /** Desenho do artesanato, ou ícone simples sobre `color` */
  craft?: Craft;
  icon?: IconName;
  color?: string;
}

const COLUMN = 160;
const ROW = 160;

/** Caixas soltas sobre a grade de pontos. Dá para arrastar; a posição fica guardada */
@Component({
  selector: 'app-tiles',
  imports: [CraftIcon, Icon],
  template: `
    <div
      class="area dots"
      (pointermove)="move($event)"
      (pointerup)="drop()"
      (pointercancel)="drop()"
    >
      @for (t of placed(); track t.tile.id) {
        <button
          type="button"
          [style.left.px]="t.x"
          [style.top.px]="t.y"
          [class.dragging]="drag()?.id === t.tile.id"
          (pointerdown)="grab($event, t.tile.id, t.x, t.y)"
          (click)="open(t.tile)"
        >
          @if (t.tile.craft; as craft) {
            <app-craft-icon [craft]="craft" />
          } @else {
            <span class="icon" [style.background]="t.tile.color"
              ><app-icon [name]="t.tile.icon" [size]="36" [weight]="1.9"
            /></span>
          }
          <strong>{{ t.tile.label }}</strong>
          <small>{{ t.tile.sub }}</small>
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      flex: 1;
      display: flex;
    }
    .area {
      position: relative;
      flex: 1;
      min-width: 1200px;
      min-height: 840px;
      user-select: none;
    }
    button {
      position: absolute;
      display: flex;
      flex-direction: column;
      align-items: center;
      width: 140px;
      padding: 0;
      border: 0;
      border-radius: 16px;
      background: transparent;
      color: var(--text);
      font: 400 13px/18px var(--font);
      text-align: center;
      touch-action: none;
    }
    .dragging {
      z-index: 1;
      cursor: grabbing;
    }
    .icon {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 72px;
      height: 72px;
      border-radius: 16px;
      color: var(--ink);
    }
    strong {
      margin-top: 9px;
      max-width: 100%;
      font-size: 16px;
      line-height: 20px;
      overflow-wrap: anywhere;
    }
    small {
      margin-top: 2px;
      font-size: 13px;
      color: #9a9a9a;
    }
  `,
})
export class Tiles {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  readonly tiles = input.required<Tile[]>();
  /** 'home' ou o id do artesanato */
  readonly scope = input.required<string>();
  /** Caixas por linha antes de quebrar */
  readonly perRow = input(6);

  protected readonly drag = signal<{
    id: string;
    dx: number;
    dy: number;
    x: number;
    y: number;
  } | null>(null);
  private moved = false;
  private start = { x: 0, y: 0 };

  protected readonly placed = computed(() => {
    const saved = this.store.preferences().positions[this.scope()] ?? {};
    const drag = this.drag();
    return this.tiles().map((tile, i) => {
      const spot = saved[tile.id] ?? {
        x: 240 + (i % this.perRow()) * COLUMN,
        y: 140 + Math.floor(i / this.perRow()) * ROW,
      };
      return drag?.id === tile.id ? { tile, x: drag.x, y: drag.y } : { tile, ...spot };
    });
  });

  protected grab(event: PointerEvent, id: string, x: number, y: number): void {
    if (event.button) return;
    this.moved = false;
    this.start = { x: event.clientX, y: event.clientY };
    this.drag.set({ id, dx: event.clientX - x, dy: event.clientY - y, x, y });
  }

  protected move(event: PointerEvent): void {
    const drag = this.drag();
    if (!drag) return;
    if (!this.moved && Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) < 5)
      return;
    this.moved = true;
    const snap = (v: number) => Math.max(0, Math.round(v / 10) * 10);
    this.drag.set({ ...drag, x: snap(event.clientX - drag.dx), y: snap(event.clientY - drag.dy) });
  }

  protected drop(): void {
    const drag = this.drag();
    this.drag.set(null);
    if (!drag || !this.moved) return;
    const positions = this.store.preferences().positions;
    this.store.setPreferences({
      positions: {
        ...positions,
        [this.scope()]: { ...positions[this.scope()], [drag.id]: { x: drag.x, y: drag.y } },
      },
    });
  }

  protected open(tile: Tile): void {
    if (this.moved) this.moved = false;
    else void this.router.navigate(tile.link, { queryParams: tile.query });
  }
}
