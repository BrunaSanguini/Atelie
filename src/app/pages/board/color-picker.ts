import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { Icon } from '../../ui/icon';
import {
  ColorFormat,
  Hsv,
  fromHsl,
  fromHsv,
  fromRgb,
  parseColor,
  toHsl,
  toHsv,
  toRgb,
} from './colors';
import { clamp } from './geometry';

interface EyeDropperWindow {
  EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> };
}
const FORMATS: ColorFormat[] = ['hex', 'rgb', 'hsl'];

/** Escolha de cor: matriz, matiz, conta-gotas e código */
@Component({
  selector: 'app-color-picker',
  imports: [Icon],
  template: `
    <div
      class="matrix"
      role="slider"
      tabindex="0"
      aria-label="Tom da cor. Use as setas para mudar"
      [attr.aria-valuetext]="hex()"
      [style.background-color]="pure()"
      (pointerdown)="grab($event)"
      (pointermove)="drag($event)"
      (keydown)="step($event)"
    >
      <span
        [style.left.%]="hsv().s * 100"
        [style.top.%]="(1 - hsv().v) * 100"
        [style.background]="hex()"
      ></span>
    </div>
    <div class="line">
      @if (dropper) {
        <button
          type="button"
          class="icon-btn"
          aria-label="Pegar uma cor da tela"
          title="Pegar uma cor da tela"
          (click)="pick()"
        >
          <app-icon name="dropper" />
        </button>
      }
      <span class="sample" [style.background]="hex()"></span>
      <input
        type="range"
        class="hue"
        min="0"
        max="359"
        aria-label="Matiz"
        [value]="hsv().h"
        (input)="set({ h: +$any($event.target).value })"
      />
    </div>
    <div class="code">
      @if (format() === 'hex') {
        <label
          ><input
            class="field"
            spellcheck="false"
            [value]="hex()"
            (change)="write($any($event.target))"
            (keydown.enter)="write($any($event.target))"
          />HEX</label
        >
      } @else {
        @for (p of parts(); track p.name) {
          <label
            ><input
              class="field"
              inputmode="numeric"
              [value]="p.value"
              (change)="writePart($index, $any($event.target))"
              (keydown.enter)="writePart($index, $any($event.target))"
            />{{ p.name }}</label
          >
        }
      }
      <button
        type="button"
        class="icon-btn"
        aria-label="Trocar entre HEX, RGB e HSL"
        title="Trocar entre HEX, RGB e HSL"
        (click)="nextFormat()"
      >
        <app-icon name="swap" [size]="17" />
      </button>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 236px;
    }
    .matrix {
      position: relative;
      height: 140px;
      border-radius: 4px;
      background-image:
        linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent);
      cursor: crosshair;
      touch-action: none;
    }
    .matrix span {
      position: absolute;
      width: 18px;
      height: 18px;
      margin: -9px;
      border: 3px solid #fff;
      border-radius: 50%;
      box-shadow: 0 0 3px #000a;
      pointer-events: none;
    }
    .line,
    .code {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 8px;
    }
    .sample {
      flex: none;
      width: 30px;
      height: 30px;
      border: 1px solid #ffffff40;
      border-radius: 50%;
    }
    .line .icon-btn {
      width: 30px;
    }
    .hue {
      flex: 1;
      min-width: 0;
      height: 12px;
      margin: 0;
      appearance: none;
      border-radius: 6px;
      background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
    }
    .hue::-webkit-slider-thumb {
      appearance: none;
      width: 18px;
      height: 18px;
      border: 3px solid #fff;
      border-radius: 50%;
      background: transparent;
      box-shadow: 0 0 3px #000a;
    }
    .code {
      align-items: flex-start;
    }
    .code label {
      flex: 1;
      min-width: 0;
      font-size: 12px;
      text-align: center;
      color: var(--muted);
      cursor: default;
    }
    .code .field {
      height: 36px;
      margin-bottom: 3px;
      padding: 0 4px;
      text-align: center;
    }
    .code .icon-btn {
      width: 24px;
      height: 36px;
    }
  `,
})
export class ColorPicker {
  readonly value = input.required<string>();
  readonly picked = output<string>();

  protected readonly hsv = signal<Hsv>({ h: 0, s: 0, v: 0 });
  protected readonly hex = computed(() => fromHsv(this.hsv()));
  protected readonly pure = computed(() => fromHsv({ h: this.hsv().h, s: 1, v: 1 }));
  protected readonly format = signal<ColorFormat>('hex');
  protected readonly parts = computed(() => {
    const rgb = this.format() === 'rgb';
    const values = rgb ? toRgb(this.hex()) : toHsl(this.hex());
    return values.map((value, i) => ({ name: (rgb ? 'RGB' : 'HSL')[i], value }));
  });
  protected readonly dropper = (window as EyeDropperWindow).EyeDropper;

  constructor() {
    // Preto, branco e cinza não têm matiz: só lê a cor de fora quando ela é mesmo outra
    effect(() => {
      const value = this.value().toUpperCase();
      if (value !== untracked(this.hex)) this.hsv.set(toHsv(value));
    });
  }

  protected set(patch: Partial<Hsv>): void {
    this.hsv.update((c) => ({ ...c, ...patch }));
    this.picked.emit(this.hex());
  }
  protected grab(event: PointerEvent): void {
    if (event.button) return;
    const matrix = event.currentTarget as HTMLElement;
    matrix.setPointerCapture(event.pointerId);
    matrix.focus({ preventScroll: true });
    this.drag(event);
  }
  protected drag(event: PointerEvent): void {
    if (!(event.buttons & 1)) return;
    const r = (event.currentTarget as Element).getBoundingClientRect();
    this.set({
      s: clamp((event.clientX - r.left) / r.width, 0, 1),
      v: 1 - clamp((event.clientY - r.top) / r.height, 0, 1),
    });
  }
  protected step(event: KeyboardEvent): void {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[
      event.key
    ];
    if (!move) return;
    event.preventDefault();
    const { s, v } = this.hsv();
    this.set({ s: clamp(s + move[0] * 0.02, 0, 1), v: clamp(v + move[1] * 0.02, 0, 1) });
  }
  protected async pick(): Promise<void> {
    // Esc no conta-gotas rejeita a promessa
    const found = await new this.dropper!().open().catch(() => null);
    if (found) this.apply(found.sRGBHex);
  }

  protected nextFormat(): void {
    this.format.update((f) => FORMATS[(FORMATS.indexOf(f) + 1) % FORMATS.length]);
  }
  protected write(field: HTMLInputElement): void {
    this.apply(parseColor(field.value));
    field.value = this.hex();
  }
  protected writePart(index: number, field: HTMLInputElement): void {
    const values = this.parts().map((p) => p.value);
    const n = parseInt(field.value, 10);
    if (n >= 0) values[index] = n;
    this.apply(this.format() === 'rgb' ? fromRgb(values) : fromHsl(values));
    field.value = String(this.parts()[index].value);
  }
  private apply(color: string | null): void {
    if (!color || color.toUpperCase() === this.hex()) return;
    this.hsv.set(toHsv(color));
    this.picked.emit(this.hex());
  }
}
