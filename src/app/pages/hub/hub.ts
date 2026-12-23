import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { isBase, isCross } from '../../core/catalog';
import { Store } from '../../core/store';
import { count, newId } from '../../core/text';
import { Icon } from '../../ui/icon';
import { Shell } from '../../ui/shell';
import { Tile, Tiles } from '../../ui/tiles';

/** Primeira página de um artesanato: as funcionalidades e as listas dele */
@Component({
  selector: 'app-hub',
  imports: [Shell, Tiles, Icon, RouterLink],
  template: `
    @if (item(); as c) {
      <app-shell [craft]="c.id" [nav]="false">
        <ng-container tools>
          <a class="tool main" [routerLink]="['/a', c.id, 'nova-receita']" aria-label="Nova receita"
            ><span><app-icon name="recipe" /></span>Projeto</a
          >
          <button type="button" class="tool" aria-label="Nova lista" (click)="addList()">
            <span><app-icon name="list" /></span>Lista
          </button>
          @if (c.custom) {
            <a class="tool" [routerLink]="['/a', c.id, 'editar']"
              ><span><app-icon name="pencil" /></span>Editar</a
            >
          }
        </ng-container>
        <app-tiles [scope]="c.id" [tiles]="tiles()" />
      </app-shell>
    } @else {
      <app-shell><p class="page empty">Este artesanato não existe mais.</p></app-shell>
    }
  `,
  styleUrl: '../../ui/tool.css',
})
export class Hub {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  readonly craft = input.required<string>();
  protected readonly item = computed(() => this.store.craft(this.craft()));

  protected readonly tiles = computed<Tile[]>(() => {
    const craft = this.item();
    if (!craft) return [];
    const { id, color } = craft;
    const none = (n: number, one: string, many: string, zero: string) =>
      n ? count(n, one, many) : zero;
    const at = (path: string) => ['/a', id, path];
    const lists = this.store.lists().filter((l) => l.craftId === id);
    const tiles: Tile[] = [
      {
        id: 'projetos',
        label: 'Projetos',
        icon: 'recipe',
        color,
        link: at('projetos'),
        sub: none(
          this.store.projects().filter((p) => p.craftId === id).length,
          'projeto',
          'projetos',
          'Nenhum ainda',
        ),
      },
      {
        id: 'listas',
        label: 'Listas',
        icon: 'list',
        color,
        link: at('listas'),
        sub: none(lists.length, 'lista', 'listas', 'Nenhuma ainda'),
      },
      {
        id: 'quadro',
        label: 'Quadro',
        icon: 'board',
        color,
        link: at('quadro'),
        sub: none(this.store.board(id).items.length, 'cartão', 'cartões', 'Em branco'),
      },
      {
        id: 'materiais',
        label: 'Materiais',
        icon: 'material',
        color,
        link: at('materiais'),
        sub: none(
          this.store.materials().filter((m) => m.use.includes(id)).length,
          'item',
          'itens',
          'Nenhum ainda',
        ),
      },
    ];
    if (isBase(id)) {
      tiles.push(
        {
          id: 'consulta',
          label: 'Consulta',
          icon: 'book',
          color,
          link: at('consulta'),
          sub: isCross(id) ? '2 guias' : '3 guias',
        },
        {
          id: 'assistente',
          label: 'Assistente',
          icon: 'chat',
          color,
          link: at('assistente'),
          sub: 'Ollama',
        },
      );
    }
    const pins = lists.map<Tile>((l) => ({
      id: l.id,
      label: l.title || 'Lista sem nome',
      icon: 'list',
      color: '#D9D6CC',
      link: at('listas'),
      query: { item: l.id },
      sub: none(
        l.items.filter((i) => !i.done).length,
        'item',
        'itens',
        l.items.length ? 'Tudo feito' : 'Vazia',
      ),
    }));
    return [...tiles, ...pins];
  });

  protected addList(): void {
    const id = newId();
    this.store.change({
      lists: [...this.store.lists(), { id, craftId: this.craft(), title: 'Nova lista', items: [] }],
    });
    void this.router.navigate(['/a', this.craft(), 'listas'], { queryParams: { item: id } });
  }
}
