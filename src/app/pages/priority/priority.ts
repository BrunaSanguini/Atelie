import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Project, Status } from '../../../../shared/models';
import { Inventory } from '../../core/inventory';
import { pendingText, startedText } from '../../core/projects';
import { Store } from '../../core/store';
import { Toast } from '../../core/toast';
import { Icon } from '../../ui/icon';
import { Shell } from '../../ui/shell';
import { Tabs } from '../../ui/tabs';

type Row = Project & { missing: number | null };

@Component({
  selector: 'app-priority',
  imports: [Shell, Tabs, Icon, RouterLink, NgTemplateOutlet],
  templateUrl: './priority.html',
  styleUrl: './priority.css',
})
export class Priority {
  private readonly store = inject(Store);
  private readonly inventory = inject(Inventory);
  private readonly toast = inject(Toast);

  protected readonly craft = signal('');
  protected readonly onlyReady = signal(false);
  protected readonly dragging = signal<string | null>(null);

  protected readonly tabs = computed(() => [
    { id: '', label: 'Todos' },
    ...this.store.crafts().map((c) => ({ id: c.id, label: c.name })),
  ]);
  private readonly rows = computed<Row[]>(() =>
    this.store.projects().map((p) => ({ ...p, missing: this.inventory.missing(p) })),
  );
  /** A fila inteira, para o número de cada projeto não mudar com o filtro */
  private readonly line = computed(() => this.rows().filter((r) => r.status === 'Quero fazer'));
  protected readonly doing = computed(() =>
    this.rows().filter((r) => r.status === 'Fazendo' && this.seen(r)),
  );
  protected readonly queue = computed(() =>
    this.line().filter((r) => this.seen(r) && (!this.onlyReady() || isReady(r))),
  );
  protected readonly readyCount = computed(
    () => this.line().filter((r) => this.seen(r) && isReady(r)).length,
  );

  private seen(r: Row): boolean {
    return !this.craft() || r.craftId === this.craft();
  }
  protected position(r: Row): number {
    return this.line().findIndex((x) => x.id === r.id) + 1;
  }
  protected craftOf(r: Row) {
    return this.store.craft(r.craftId);
  }
  protected pending(r: Row): string {
    return pendingText(r, r.missing);
  }

  /** Prazo em dias: texto e se está perto */
  protected left(due: string): { text: string; near: boolean } {
    const [y, m, d] = due.split('-').map(Number);
    if (!y || !m || !d) return { text: '', near: false };
    const now = new Date();
    const days = Math.round(
      (Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) /
        86_400_000,
    );
    const text =
      days === 0
        ? 'É hoje'
        : days === 1
          ? 'Amanhã'
          : days > 0
            ? `Faltam ${days} dias`
            : days === -1
              ? 'Atrasou 1 dia'
              : `Atrasou ${-days} dias`;
    return { text, near: days <= 7 };
  }

  protected setDue(r: Row, due: string): void {
    this.store.updateProject(r.id, { due }, 'due');
  }
  protected start(r: Row): void {
    this.setStatus(r, 'Fazendo', startedText(r, r.missing));
  }
  protected pause(r: Row): void {
    this.setStatus(r, 'Quero fazer', `${r.name} voltou para o começo da fila.`);
  }
  protected finish(r: Row): void {
    this.setStatus(r, 'Concluído', `${r.name} foi concluído.`);
  }
  /** A ordem da lista de projetos é a ordem da fila; quem volta para a fila entra no começo */
  private setStatus(r: Row, status: Status, text: string): void {
    const rest = this.store.projects().filter((p) => p.id !== r.id);
    const item = { ...this.store.project(r.id)!, status };
    this.store.change({ projects: status === 'Quero fazer' ? [item, ...rest] : [...rest, item] });
    this.toast.show(text);
  }

  // ---------------------------------------------------------------- ordem

  private move(id: string, target: string, after: boolean): void {
    const all = this.store.projects();
    const rest = all.filter((p) => p.id !== id);
    const at = rest.findIndex((p) => p.id === target);
    const item = all.find((p) => p.id === id);
    if (!item || at < 0) return;
    rest.splice(at + (after ? 1 : 0), 0, item);
    this.store.change({ projects: rest }, `fila:${id}`);
  }
  protected grab(event: PointerEvent, r: Row): void {
    if (event.button) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.dragging.set(r.id);
  }
  protected drag(event: PointerEvent, list: HTMLElement): void {
    const id = this.dragging();
    if (!id) return;
    const rows = [...list.querySelectorAll<HTMLElement>('[data-row]')];
    const from = rows.findIndex((x) => x.dataset['row'] === id);
    const to = rows.findIndex((x) => {
      const b = x.getBoundingClientRect();
      return event.clientY >= b.top && event.clientY < b.bottom;
    });
    if (to < 0 || from < 0 || to === from) return;
    this.move(id, rows[to].dataset['row']!, to > from);
  }
  protected byKey(event: KeyboardEvent, index: number): void {
    const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    const other = this.queue()[index + step];
    if (!step) return;
    event.preventDefault();
    if (!other) return;
    const button = event.currentTarget as HTMLElement;
    this.move(this.queue()[index].id, other.id, step > 0);
    setTimeout(() => button.focus());
  }
}

function isReady(r: Row): boolean {
  return r.missing === 0 && r.own === 'Tenho';
}
