import { Component, computed, effect, inject, input } from '@angular/core';
import type { CraftList, ListItem } from '../../../../shared/models';
import { spotlight } from '../../core/spotlight';
import { Store } from '../../core/store';
import { newId } from '../../core/text';
import { Toast } from '../../core/toast';
import { Icon } from '../../ui/icon';
import { Shell } from '../../ui/shell';

@Component({
  selector: 'app-lists',
  imports: [Shell, Icon],
  templateUrl: './lists.html',
  styleUrl: './lists.css',
})
export class Lists {
  private readonly store = inject(Store);
  private readonly toast = inject(Toast);
  readonly craft = input.required<string>();
  /** Id de uma lista ou de um item, para destacar */
  readonly item = input<string>();
  readonly v = input<string>();

  protected readonly lists = computed(() =>
    this.store.lists().filter((l) => l.craftId === this.craft()),
  );

  constructor() {
    effect(() => {
      this.v();
      const id = this.item();
      if (id) spotlight(`[data-id="${CSS.escape(id)}"]`);
    });
  }

  protected progress(list: CraftList): string {
    return list.items.length
      ? `${list.items.filter((i) => i.done).length} de ${list.items.length}`
      : 'Vazia';
  }
  protected add(): void {
    this.store.change({
      lists: [
        ...this.store.lists(),
        { id: newId(), craftId: this.craft(), title: 'Nova lista', items: [] },
      ],
    });
  }
  protected remove(list: CraftList): void {
    this.store.change({ lists: this.store.lists().filter((l) => l !== list) });
    this.toast.show(`A lista ${list.title} foi excluída.`);
  }
  protected rename(list: CraftList, title: string): void {
    this.patch(list.id, { title }, 'title');
  }
  protected addItem(list: CraftList, field: HTMLInputElement): void {
    const text = field.value.trim();
    if (!text) return;
    field.value = '';
    this.patch(list.id, { items: [...list.items, { id: newId(), text, done: false }] });
  }
  protected setItem(list: CraftList, item: ListItem, patch: Partial<ListItem>): void {
    this.patch(
      list.id,
      { items: list.items.map((i) => (i.id === item.id ? { ...i, ...patch } : i)) },
      'text' in patch ? item.id : '',
    );
  }
  protected removeItem(list: CraftList, item: ListItem): void {
    this.patch(list.id, { items: list.items.filter((i) => i.id !== item.id) });
  }
  protected up(list: CraftList, index: number): void {
    const items = [...list.items];
    [items[index - 1], items[index]] = [items[index], items[index - 1]];
    this.patch(list.id, { items });
  }

  private patch(id: string, patch: Partial<CraftList>, group = ''): void {
    this.store.change(
      { lists: this.store.lists().map((l) => (l.id === id ? { ...l, ...patch } : l)) },
      group && `lista:${id}:${group}`,
    );
  }
}
