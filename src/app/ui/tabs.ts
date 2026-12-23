import { Component, input, output } from '@angular/core';

export interface Tab {
  id: string;
  label: string;
}

/** Fileira de opções em que uma fica marcada (filtros, artesanatos, guias) */
@Component({
  selector: 'app-tabs',
  template: `
    <div role="group" [attr.aria-label]="label()" [class.boxed]="boxed()">
      @for (t of tabs(); track t.id) {
        <button type="button" [attr.aria-pressed]="t.id === active()" (click)="picked.emit(t.id)">
          {{ t.label }}
        </button>
      }
    </div>
  `,
  styles: `
    div {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .boxed {
      width: fit-content;
      gap: 2px;
      padding: 2px;
      border-radius: 8px;
      background: var(--tabs-bg, var(--panel));
    }
    button {
      min-height: 42px;
      padding: 0 13px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--muted);
      font: 500 14px var(--font);
    }
    button:hover {
      color: #fff;
    }
    [aria-pressed='true'] {
      background: var(--raised);
      color: #fff;
    }
  `,
})
export class Tabs {
  readonly tabs = input.required<readonly Tab[]>();
  readonly active = input.required<string>();
  readonly label = input('');
  readonly boxed = input(false);
  readonly picked = output<string>();
}
