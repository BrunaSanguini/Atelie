import { Component, computed, input } from '@angular/core';
import { Craft, inkFor } from '../core/catalog';

/** Caixa colorida com o desenho do artesanato */
@Component({
  selector: 'app-craft-icon',
  template: `
    <span [style.background]="craft().color">
      <svg
        width="40"
        height="40"
        [attr.viewBox]="craft().custom ? '0 0 24 24' : '0 0 40 40'"
        fill="none"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        @switch (craft().id) {
          @case ('trico') {
            <path d="M7 5l16 18M33 5L17 23" stroke="#A9737E" stroke-width="3" />
            <path d="M20 13a12 12 0 1 1 0 24a12 12 0 1 1 0-24Z" fill="#2B2B2B" />
            <path
              d="M10 22c7-3 14-1 19 5M9 27c5-2 10 0 14 7M18 14c6 1 10 4 12 9"
              stroke="#E3B7BE"
              stroke-width="1.8"
            />
          }
          @case ('croche') {
            <path d="M5 33c6-6 11 4 17 0s8-4 13-1" stroke="#A8884A" stroke-width="3" />
            <path d="M32 5L17 25c-2 3-7 1-5-3" stroke="#2B2B2B" stroke-width="3" />
          }
          @case ('ponto-cruz') {
            <path d="M23 8l9 9M32 8l-9 9M8 23l9 9M17 23l-9 9" stroke="#7E966A" stroke-width="3" />
            <path d="M8 8l9 9M17 8l-9 9M23 23l9 9M32 23l-9 9" stroke="#2B2B2B" stroke-width="3" />
          }
          @default {
            <path [attr.d]="craft().custom?.icon" [attr.stroke]="ink()" stroke-width="1.9" />
          }
        }
      </svg>
    </span>
  `,
  styles: `
    span {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 72px;
      height: 72px;
      border-radius: 16px;
    }
  `,
})
export class CraftIcon {
  readonly craft = input.required<Craft>();
  protected readonly ink = computed(() => inkFor(this.craft().color));
}
