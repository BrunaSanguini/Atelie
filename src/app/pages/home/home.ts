import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Store } from '../../core/store';
import { count, newId } from '../../core/text';
import { pickedFiles } from '../../ui/files';
import { Icon } from '../../ui/icon';
import { Shell } from '../../ui/shell';
import { Tile, Tiles } from '../../ui/tiles';

@Component({
  selector: 'app-home',
  imports: [Shell, Tiles, Icon, RouterLink],
  template: `
    <app-shell [nav]="false">
      <ng-container tools>
        <a class="tool main" routerLink="/novo-artesanato"
          ><span><app-icon name="boxes" /></span>Caixa</a
        >
        <button type="button" class="tool" (click)="capture()">
          <span><app-icon name="note" /></span>Nota
        </button>
        <button type="button" class="tool" (click)="capture()">
          <span><app-icon name="link" /></span>Link
        </button>
        <label class="tool file"
          ><span><app-icon name="photo" /></span>Foto<input
            type="file"
            accept="image/*"
            multiple
            aria-label="Guardar fotos"
            (change)="photos($event)"
        /></label>
        <div class="divider"></div>
        <a class="tool" routerLink="/projetos"
          ><span><app-icon name="recipe" /></span>Receitas</a
        >
        <a class="tool" routerLink="/prioridade"
          ><span><app-icon name="flag" /></span>Prioridade</a
        >
        <a class="tool" routerLink="/materiais"
          ><span><app-icon name="material" /></span>Materiais</a
        >
        <a class="tool" routerLink="/assistente"
          ><span><app-icon name="chat" /></span>Assistente</a
        >
      </ng-container>
      <a class="inbox" routerLink="/organizar">
        @if (store.inbox().length; as n) {
          <strong>{{ n }}</strong> para organizar
        } @else {
          Para organizar
        }
      </a>
      <app-tiles scope="home" [perRow]="5" [tiles]="tiles()" />
    </app-shell>
  `,
  styles: `
    .inbox {
      position: absolute;
      z-index: 2;
      right: 18px;
      top: 16px;
      display: flex;
      align-items: center;
      gap: 5px;
      min-height: 32px;
      padding: 0 11px;
      border: 1px solid #3a3a3a;
      border-radius: 3px;
      background: var(--bg);
      color: #e4e4e4;
      font-size: 14px;
      text-decoration: none;
    }
  `,
  styleUrl: '../../ui/tool.css',
})
export class Home {
  protected readonly store = inject(Store);
  private readonly router = inject(Router);

  protected readonly tiles = computed<Tile[]>(() =>
    this.store.crafts().map((craft) => {
      const n = this.store.projects().filter((p) => p.craftId === craft.id).length;
      return {
        id: craft.id,
        label: craft.name,
        sub: n ? count(n, 'projeto', 'projetos') : 'Nenhum ainda',
        link: ['/a', craft.id],
        craft,
      };
    }),
  );

  /** Nota e Link vão para Para organizar, com o campo pronto para escrever */
  protected capture(): void {
    void this.router.navigate(['/organizar'], { queryParams: { novo: 1 } });
  }

  protected async photos(event: Event): Promise<void> {
    const saved = await Promise.all(pickedFiles(event).map((f) => this.store.addFile(f)));
    if (!saved.length) return;
    const craftId = this.store.crafts()[0].id;
    this.store.change({
      inbox: [
        ...saved.map((f) => ({
          id: newId(),
          type: 'foto' as const,
          text: '',
          url: '',
          photo: f.id,
          craftId,
        })),
        ...this.store.inbox(),
      ],
    });
    void this.router.navigate(['/organizar']);
  }
}
