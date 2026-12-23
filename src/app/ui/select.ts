import { Component, computed, input, output } from '@angular/core';

export type Option = string | { value: string; label: string };

/** <select> do app. Mostra o valor atual mesmo que ele não esteja nas opções */
@Component({
  selector: 'app-select',
  template: `
    <select
      class="field"
      [attr.aria-label]="label()"
      (change)="changed.emit($any($event.target).value)"
    >
      @for (o of list(); track o.value) {
        <option [value]="o.value" [selected]="o.value === value()">{{ o.label }}</option>
      }
    </select>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
  `,
})
export class Select {
  readonly value = input.required<string>();
  readonly options = input.required<readonly Option[]>();
  readonly label = input<string>();
  readonly changed = output<string>();
  protected readonly list = computed(() => {
    const all = this.options().map((o) =>
      typeof o === 'string' ? { value: o, label: o || 'Não informado' } : o,
    );
    const value = this.value();
    return all.some((o) => o.value === value)
      ? all
      : [{ value, label: value || 'Não informado' }, ...all];
  });
}
