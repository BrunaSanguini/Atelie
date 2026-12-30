import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SearchDialog } from './ui/search-dialog';
import { Store } from './core/store';
import { Toast } from './core/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SearchDialog],
  host: { '(document:keydown)': 'shortcut($event)' },
  template: `
    @for (warning of warnings(); track warning) {
      <p class="notice" role="alert">{{ warning }}</p>
    }
    @if (store.saveError()) {
      <p class="notice" role="alert">
        Não consegui gravar na pasta de dados. Confira se há espaço e se a pasta existe. Vou tentar
        de novo na próxima mudança.
      </p>
    }
    <router-outlet />
    <app-search-dialog />
    <div class="toast" role="status">
      @if (toast.text(); as text) {
        <div>
          <span>{{ text }}</span>
          @if (toast.undoable()) {
            <button type="button" (click)="toast.undo()">Desfazer</button>
          } @else {
            <button type="button" (click)="toast.close()">Fechar</button>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .notice {
      padding: 10px 20px;
      background: var(--accent);
      color: var(--ink);
      font-weight: 600;
    }
    .toast {
      position: fixed;
      z-index: 50;
      left: 0;
      right: 0;
      bottom: 24px;
      display: flex;
      justify-content: center;
      pointer-events: none;
    }
    .toast div {
      display: flex;
      align-items: center;
      gap: 16px;
      min-height: 48px;
      max-width: 90vw;
      padding: 0 8px 0 18px;
      border-radius: 8px;
      background: var(--text);
      color: var(--ink);
      box-shadow: 0 6px 20px #00000099;
      pointer-events: auto;
    }
    .toast button {
      min-height: 44px;
      padding: 0 12px;
      border: 0;
      background: transparent;
      color: var(--ink);
      font: 700 15px var(--font);
      text-decoration: underline;
    }
  `,
})
export class App {
  protected readonly store = inject(Store);
  protected readonly toast = inject(Toast);
  protected readonly warnings = () => this.store.info().warnings;

  /** Ctrl+Z e Ctrl+Y. Dentro de um campo de texto, vale o desfazer do próprio campo */
  protected shortcut(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const target = event.target as HTMLElement;
    if (
      target.closest(
        'textarea, input:not([type=checkbox]):not([type=file]), [contenteditable=true], [role=dialog]',
      )
    )
      return;
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) this.store.undo();
    else if (key === 'y' || (key === 'z' && event.shiftKey)) this.store.redo();
    else return;
    event.preventDefault();
    this.toast.close();
  }
}
