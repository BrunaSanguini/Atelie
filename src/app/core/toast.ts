import { Injectable, inject, signal } from '@angular/core';
import { Store } from './store';

/** Aviso no pé da tela, com Desfazer quando a ação muda dados */
@Injectable({ providedIn: 'root' })
export class Toast {
  private readonly store = inject(Store);
  private timer = 0;
  readonly text = signal('');
  readonly undoable = signal(false);

  show(text: string, undoable = true): void {
    this.text.set(text);
    this.undoable.set(undoable);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.close(), 8000);
  }
  undo(): void {
    this.store.undo();
    this.close();
  }
  close(): void {
    this.text.set('');
  }
}
