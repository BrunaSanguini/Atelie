import { Component, computed, input } from '@angular/core';
import { ICONS, IconName } from '../core/catalog';

@Component({
  selector: 'app-icon',
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 24 24"
      [attr.fill]="filled() ? 'currentColor' : 'none'"
      stroke="currentColor"
      [attr.stroke-width]="weight()"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path [attr.d]="d()" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
  `,
})
export class Icon {
  readonly name = input<IconName>();
  /** Desenho avulso, no lugar de `name` */
  readonly path = input('');
  readonly size = input(20);
  readonly weight = input(1.8);
  readonly filled = input(false);
  protected readonly d = computed(() => {
    const name = this.name();
    return name ? ICONS[name] : this.path();
  });
}
