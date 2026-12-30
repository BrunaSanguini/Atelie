import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Project, ProjectsView, Status } from '../../../../shared/models';
import { IconName, STATUSES, STATUS_COLORS } from '../../core/catalog';
import { Inventory } from '../../core/inventory';
import { startedText } from '../../core/projects';
import { Store, photoUrl } from '../../core/store';
import { count, fold, money } from '../../core/text';
import { Toast } from '../../core/toast';
import { Icon } from '../../ui/icon';
import { Select } from '../../ui/select';
import { Shell } from '../../ui/shell';
import { Tabs } from '../../ui/tabs';

type Filter = 'Todos' | 'Não gostei' | Status;
type SortKey = 'name' | 'kind' | 'pattern' | 'status' | 'missing' | 'own' | 'cost';
type Scope = 'Tudo' | 'Nome' | 'Receita' | 'Padrão';
type Row = Project & { missing: number | null; cost: number | null };

const ALL = 'Todas as categorias';
const FILTERS: [Filter, string][] = [
  ['Todos', 'Todos'],
  ['Quero fazer', 'Quero fazer'],
  ['Fazendo', 'Fazendo'],
  ['Concluído', 'Concluídos'],
  ['Abandonado', 'Abandonados'],
  ['Não gostei', 'Não gostei'],
];
const VIEWS: { id: ProjectsView; label: string; icon: IconName }[] = [
  { id: 'lista', label: 'Lista', icon: 'rows' },
  { id: 'galeria', label: 'Galeria', icon: 'gallery' },
];
const VERBS: Record<Status, string> = {
  'Quero fazer': 'Começar',
  Fazendo: 'Concluir',
  Concluído: 'Refazer',
  Abandonado: 'Retomar',
};

@Component({
  selector: 'app-projects',
  imports: [NgTemplateOutlet, Shell, Tabs, Select, Icon, RouterLink],
  templateUrl: './projects.html',
  styleUrl: './projects.css',
})
export class Projects {
  private readonly store = inject(Store);
  private readonly inventory = inject(Inventory);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  readonly craft = input<string>();

  protected readonly statuses = STATUSES;
  protected readonly verbs = VERBS;
  protected readonly views = VIEWS;
  protected readonly photoUrl = photoUrl;
  protected readonly view = computed(() => this.store.preferences().projectsView ?? 'lista');
  protected readonly scopes: Scope[] = ['Tudo', 'Nome', 'Receita', 'Padrão'];
  protected readonly hints: Record<Scope, string> = {
    Tudo: 'Buscar por nome, receita ou padrão',
    Nome: 'Nome do projeto',
    Receita: 'Nome da receita ou de quem criou',
    Padrão: 'Ex.: barra 2x2, trança',
  };
  protected readonly columns: { key: SortKey; label: string; width: string }[] = [
    { key: 'name', label: 'Projeto', width: '18%' },
    { key: 'kind', label: 'Peça', width: '10%' },
    { key: 'pattern', label: 'Padrão', width: '12%' },
    { key: 'status', label: 'Andamento', width: '15%' },
    { key: 'missing', label: 'Materiais', width: '11%' },
    { key: 'own', label: 'Receita', width: '10%' },
    { key: 'cost', label: 'Custo', width: '9%' },
  ];

  protected readonly scope = signal<Scope>('Tudo');
  protected readonly query = signal('');
  protected readonly filter = linkedSignal<string | undefined, Filter>({
    source: this.craft,
    computation: () => 'Todos',
  });
  protected readonly cat = linkedSignal<string | undefined, string>({
    source: this.craft,
    computation: () => ALL,
  });
  /** Na galeria não há cabeçalho para clicar, então a ordem vem de uma lista */
  protected readonly orders = computed(() => [
    { value: '', label: 'Ordem de cadastro' },
    ...this.columns.map((c) => ({ value: c.key, label: `Por ${c.label.toLowerCase()}` })),
  ]);
  protected readonly sort = signal<{ key: SortKey; dir: 1 | -1 } | null>(null);

  protected readonly tabs = computed(() => [
    { id: '', label: 'Todos' },
    ...this.store.crafts().map((c) => ({ id: c.id, label: c.name })),
  ]);
  protected readonly newLink = computed(() => [
    '/a',
    this.craft() ?? this.store.crafts()[0].id,
    'nova-receita',
  ]);

  private readonly mine = computed<Row[]>(() =>
    this.store
      .projects()
      .filter((p) => !this.craft() || p.craftId === this.craft())
      .map((p) => ({ ...p, missing: this.inventory.missing(p), cost: this.inventory.cost(p) })),
  );
  protected readonly cats = computed(() => [ALL, ...new Set(this.mine().map((r) => r.cat))]);
  protected readonly filters = computed(() =>
    FILTERS.map(([id, label]) => ({
      id,
      label: `${label} ${this.mine().filter((r) => matches(r, id)).length}`,
    })),
  );

  protected readonly rows = computed(() => {
    const words = fold(this.query()).split(/\s+/).filter(Boolean);
    const text = (r: Row) =>
      fold(
        {
          Tudo: [r.name, r.recipe, r.designer, r.pattern, r.kind].join(' '),
          Nome: r.name,
          Receita: `${r.recipe} ${r.designer}`,
          Padrão: r.pattern,
        }[this.scope()],
      );
    const rows = this.mine().filter(
      (r) =>
        matches(r, this.filter()) &&
        (this.cat() === ALL || r.cat === this.cat()) &&
        words.every((w) => text(r).includes(w)),
    );
    const sort = this.sort();
    if (!sort) return rows;
    return rows.sort((a, b) => {
      const [x, y] = [a[sort.key], b[sort.key]];
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
      return (
        (typeof x === 'number' && typeof y === 'number'
          ? x - y
          : String(x).localeCompare(String(y), 'pt-BR')) * sort.dir
      );
    });
  });
  protected readonly countText = computed(() => count(this.rows().length, 'projeto', 'projetos'));
  protected readonly total = computed(() =>
    money(this.rows().reduce((a, r) => a + (r.cost ?? 0), 0)),
  );
  protected readonly emptyText = computed(() =>
    this.mine().length
      ? 'Nenhum projeto com esses filtros.'
      : 'Nenhum projeto ainda. Comece por Nova receita.',
  );

  protected craftOf(r: Row) {
    return this.craft() ? undefined : this.store.craft(r.craftId);
  }
  protected readonly statusColor = (r: Row) => STATUS_COLORS[r.status];
  protected materialText(r: Row): string {
    return r.status === 'Concluído'
      ? 'Usados'
      : r.missing === null
        ? 'A definir'
        : r.missing
          ? `Falta ${r.missing}`
          : 'Tenho tudo';
  }
  protected readonly costText = (r: Row) => (r.cost === null ? 'A definir' : money(r.cost));

  protected pickCraft(id: string): void {
    void this.router.navigate(id ? ['/a', id, 'projetos'] : ['/projetos']);
  }
  protected pickView(projectsView: ProjectsView): void {
    this.store.setPreferences({ projectsView });
  }
  protected orderBy(key: string): void {
    this.sort.set(key ? { key: key as SortKey, dir: 1 } : null);
  }
  protected sortBy(key: SortKey): void {
    this.sort.update((s) => ({ key, dir: s?.key === key && s.dir === 1 ? -1 : 1 }));
  }
  protected setStatus(r: Row, status: string): void {
    this.store.updateProject(r.id, { status: status as Status });
    this.toast.show(
      status === 'Fazendo'
        ? startedText(r, this.inventory.missing({ ...r, status }))
        : status === 'Concluído'
          ? `${r.name} foi concluído.`
          : `${r.name} mudou para ${status.toLowerCase()}.`,
    );
  }
  protected next(r: Row): void {
    this.setStatus(r, r.status === 'Fazendo' ? 'Concluído' : 'Fazendo');
  }
  protected dislike(r: Row): void {
    this.store.updateProject(r.id, { disliked: !r.disliked });
    this.toast.show(
      r.disliked ? `${r.name} saiu de Não gostei.` : `${r.name} foi marcado como Não gostei.`,
    );
  }
  protected remove(r: Row): void {
    this.store.change({ projects: this.store.projects().filter((p) => p.id !== r.id) });
    this.toast.show(`${r.name} foi excluído.`);
  }
}

function matches(r: Row, filter: Filter): boolean {
  return filter === 'Todos' || (filter === 'Não gostei' ? r.disliked : r.status === filter);
}
