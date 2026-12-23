import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconName, isBase } from '../core/catalog';
import { Store } from '../core/store';
import { Icon } from './icon';
import { SearchState } from './search-dialog';

interface NavItem {
  label: string;
  icon: IconName;
  link: string[];
}

/** Moldura das telas: topo com o caminho, barra lateral e conteúdo */
@Component({
  selector: 'app-shell',
  imports: [RouterLink, Icon],
  template: `
    <header>
      <nav aria-label="Caminho">
        <a routerLink="/">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="9" r="9" fill="#F2F2F2" />
            <path
              d="M2 7c5-2 10-1 14 3M2 11c4-1 8 0 11 4M8 1c4 1 7 3 9 7"
              fill="none"
              stroke="#282828"
              stroke-width="1.4"
              stroke-linecap="round"
            />
          </svg>
          Início
        </a>
        @if (current(); as c) {
          <span class="bar">/</span>
          <a [routerLink]="['/a', c.id]" [class.here]="!page()"
            ><span class="dye" [style.background]="c.color"></span>{{ c.name }}</a
          >
        }
        @if (page()) {
          <span class="bar">/</span><span class="here" aria-current="page">{{ page() }}</span>
        }
      </nav>
      <div>
        <button
          type="button"
          class="icon-btn"
          aria-label="Desfazer"
          title="Desfazer (Ctrl+Z)"
          [disabled]="!store.canUndo()"
          (click)="store.undo()"
        >
          <app-icon name="undo" />
        </button>
        <button
          type="button"
          class="icon-btn"
          aria-label="Refazer"
          title="Refazer (Ctrl+Y)"
          [disabled]="!store.canRedo()"
          (click)="store.redo()"
        >
          <app-icon name="redo" />
        </button>
        <button
          type="button"
          class="icon-btn"
          aria-label="Buscar"
          title="Buscar (Ctrl+K)"
          (click)="search.show(craft())"
        >
          <app-icon name="search" />
        </button>
        <a
          class="icon-btn"
          routerLink="/configuracoes"
          aria-label="Configurações"
          title="Configurações"
          ><app-icon name="sliders"
        /></a>
      </div>
    </header>
    <div class="body">
      <aside>
        <ng-content select="[tools]" />
        @if (nav()) {
          <nav aria-label="Seções">
            @for (item of items(); track item.label) {
              <a class="tool" [routerLink]="item.link" [class.on]="item.label === section()"
                ><span><app-icon [name]="item.icon" /></span>{{ item.label }}</a
              >
            }
          </nav>
        }
      </aside>
      <main><ng-content /></main>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100vh;
    }
    header {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 44px;
      padding: 0 8px 0 12px;
      background: #282828;
      border-bottom: 1px solid #171717;
      font-size: 14px;
      font-weight: 600;
      color: var(--soft);
    }
    header nav {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      white-space: nowrap;
    }
    header nav a {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 44px;
      color: inherit;
      text-decoration: none;
    }
    header nav a:hover {
      color: #fff;
    }
    header .dye {
      width: 14px;
      height: 14px;
      border-radius: 4px;
    }
    .bar {
      color: #8c8c8c;
    }
    .here {
      color: #fff !important;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    header div {
      flex: none;
      display: flex;
    }
    header .icon-btn:disabled {
      opacity: 0.4;
    }
    .body {
      flex: 1;
      min-height: 0;
      display: flex;
    }
    aside {
      flex: none;
      width: 69px;
      padding: 14px 0;
      border-right: 1px solid var(--line);
      overflow-y: auto;
      scrollbar-width: none;
    }
    main {
      flex: 1;
      min-width: 0;
      overflow: auto;
      display: flex;
      flex-direction: column;
      position: relative;
    }
  `,
  styleUrl: './tool.css',
})
export class Shell {
  protected readonly store = inject(Store);
  protected readonly search = inject(SearchState);

  /** Id do artesanato. Vazio = telas gerais */
  readonly craft = input<string>();
  readonly page = input('');
  /** Item marcado na barra lateral */
  readonly section = input('');
  readonly nav = input(true);

  protected readonly current = computed(() => this.store.craft(this.craft()));
  protected readonly items = computed<NavItem[]>(() => {
    const craft = this.current();
    if (!craft) {
      return [
        { label: 'Início', icon: 'home', link: ['/'] },
        { label: 'Receitas', icon: 'recipe', link: ['/projetos'] },
        { label: 'Prioridade', icon: 'flag', link: ['/prioridade'] },
        { label: 'Materiais', icon: 'material', link: ['/materiais'] },
        { label: 'Assistente', icon: 'chat', link: ['/assistente'] },
      ];
    }
    const at = (path: string) => ['/a', craft.id, path];
    const items: NavItem[] = [
      { label: 'Projetos', icon: 'recipe', link: at('projetos') },
      { label: 'Listas', icon: 'list', link: at('listas') },
      { label: 'Quadro', icon: 'board', link: at('quadro') },
      { label: 'Materiais', icon: 'material', link: at('materiais') },
    ];
    // Consulta e Assistente só conhecem os três artesanatos iniciais
    if (isBase(craft.id))
      items.push(
        { label: 'Consulta', icon: 'book', link: at('consulta') },
        { label: 'Assistente', icon: 'chat', link: at('assistente') },
      );
    return items;
  });
}
