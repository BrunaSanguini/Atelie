import { Component, ElementRef, computed, effect, inject, input, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import type { InboxItem } from '../../../../shared/models';
import { spotlight } from '../../core/spotlight';
import { Store, photoUrl } from '../../core/store';
import { newId } from '../../core/text';
import { Toast } from '../../core/toast';
import { imagesOf, pickedFiles } from '../../ui/files';
import { Icon } from '../../ui/icon';
import { Select } from '../../ui/select';
import { Shell } from '../../ui/shell';

const URL_RE = /^(https?:\/\/|www\.)\S+$/i;

@Component({
  selector: 'app-inbox',
  imports: [Shell, Select, Icon],
  host: { '(document:paste)': 'paste($event)' },
  templateUrl: './inbox.html',
  styleUrl: './inbox.css',
})
export class Inbox {
  protected readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  readonly item = input<string>();
  readonly v = input<string>();
  /** Chegou pelo botão Nota ou Link da home */
  readonly novo = input<string>();

  protected readonly photoUrl = photoUrl;
  protected readonly crafts = computed(() =>
    this.store.crafts().map((c) => ({ value: c.id, label: c.name })),
  );

  constructor() {
    effect(() => {
      this.v();
      const id = this.item();
      if (id) spotlight(`[data-id="${CSS.escape(id)}"]`);
      if (this.novo()) this.field().nativeElement.focus();
    });
  }

  protected href(item: InboxItem): string | null {
    return URL_RE.test(item.url)
      ? (item.url.startsWith('www.') ? 'https://' : '') + item.url
      : null;
  }
  protected add(): void {
    const field = this.field().nativeElement;
    const text = field.value.trim();
    if (!text) return;
    field.value = '';
    this.put([URL_RE.test(text) ? { type: 'link', url: text } : { type: 'nota', text }]);
  }
  protected pick(event: Event): void {
    void this.photos(pickedFiles(event));
  }
  protected paste(event: ClipboardEvent): void {
    const images = imagesOf(event.clipboardData);
    if (!images.length) return;
    event.preventDefault();
    void this.photos(images);
  }
  private async photos(files: File[]): Promise<void> {
    const saved = await Promise.all(files.map((f) => this.store.addFile(f)));
    this.put(saved.map((f) => ({ type: 'foto', photo: f.id })));
  }
  private put(items: Partial<InboxItem>[]): void {
    const craftId = this.store.crafts()[0].id;
    this.store.change({
      inbox: [
        ...items.map((x) => ({
          id: newId(),
          type: 'nota' as const,
          text: '',
          url: '',
          photo: null,
          craftId,
          ...x,
        })),
        ...this.store.inbox(),
      ],
    });
  }

  protected set(item: InboxItem, patch: Partial<InboxItem>): void {
    this.store.change(
      { inbox: this.store.inbox().map((i) => (i.id === item.id ? { ...i, ...patch } : i)) },
      'text' in patch ? `organizar:${item.id}` : '',
    );
  }
  protected toBoard(item: InboxItem): void {
    const board = this.store.board(item.craftId);
    const bottom = Math.max(90, ...board.items.map((i) => i.y + 220));
    const { id, type, text, url, photo } = item;
    this.store.change({
      inbox: this.without(item),
      boards: {
        ...this.store.boards(),
        [item.craftId]: {
          ...board,
          items: [
            ...board.items,
            { id, type, text, url, photo, x: 100, y: bottom, w: type === 'foto' ? 260 : 220 },
          ],
        },
      },
    });
    this.toast.show(`Foi para o quadro de ${this.store.craft(item.craftId)?.name}.`);
  }
  /** O item só sai daqui quando a receita é salva */
  protected toRecipe(item: InboxItem): void {
    void this.router.navigate(['/a', item.craftId, 'nova-receita'], {
      queryParams: { ideia: item.id },
    });
  }
  protected remove(item: InboxItem): void {
    this.store.change({ inbox: this.without(item) });
    this.toast.show('Ideia excluída.');
  }
  private without(item: InboxItem): InboxItem[] {
    return this.store.inbox().filter((i) => i.id !== item.id);
  }
}
