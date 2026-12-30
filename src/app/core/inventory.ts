import { Injectable, inject } from '@angular/core';
import type { Material, Project, ProjectMaterial } from '../../../shared/models';
import { YARN_GUIDES } from './reference';
import { count, fold } from './text';
import { Store } from './store';

const PLURALS: Record<string, string> = {
  Novelo: 'novelos',
  Cone: 'cones',
  Meada: 'meadas',
  unidade: 'unidades',
  jogo: 'jogos',
  pote: 'potes',
  metro: 'metros',
};

/**
 * Cruza o inventário com as receitas. Só projetos em "Fazendo" separam material, para o mesmo
 * novelo não contar para duas receitas.
 */
@Injectable({ providedIn: 'root' })
export class Inventory {
  private readonly store = inject(Store);

  /** "Merino Macia, Mostarda 207" */
  label(m: Material): string {
    const detail = m.type === 'Linha' ? [m.color, m.code].filter(Boolean).join(' ') : m.color;
    return m.name + (detail ? ', ' + detail : '');
  }

  unit(m: Pick<Material, 'type' | 'format' | 'unit'>, n: number): string {
    const unit = m.type === 'Linha' ? m.format : m.unit;
    return n === 1 ? unit.toLowerCase() : (PLURALS[unit] ?? unit);
  }

  amount(m: Material, n: number): string {
    return count(n, this.unit(m, 1), this.unit(m, 2));
  }

  /** Linhas e tecidos acabam; agulhas e acessórios voltam para a gaveta */
  isConsumed(m: Material): boolean {
    return m.type === 'Linha' || m.type === 'Tecido';
  }

  /** Agulhas que tenho deste tamanho, em milímetros com vírgula */
  needles(craftId: string, mm: string): Material[] {
    return this.store
      .materials()
      .filter(
        (m) =>
          m.type === 'Agulha' &&
          m.have > 0 &&
          m.use.includes(craftId) &&
          m.color.match(/^([\d,.]+)\s*mm/)?.[1].replace('.', ',') === mm,
      );
  }
  /** Tamanhos para escolher na receita, com a medida americana e o que já tenho */
  needleSizes(craftId: string): { value: string; hint: string }[] {
    const guide = craftId === 'croche' ? YARN_GUIDES.croche : YARN_GUIDES.trico;
    return guide.needles.map(([mm, us]) => ({
      value: `${mm} mm`,
      hint: [us && `US ${us}`, this.needles(craftId, mm).length ? 'tenho' : '']
        .filter(Boolean)
        .join(', '),
    }));
  }

  find(item: Pick<ProjectMaterial, 'name' | 'materialId'>): Material | undefined {
    const all = this.store.materials();
    return (
      all.find((m) => m.id === item.materialId) ??
      all.find((m) => fold(this.label(m)) === fold(item.name))
    );
  }

  /** Projetos em andamento que usam o material */
  users(id: string, except?: string): { project: Project; need: number }[] {
    return this.store
      .projects()
      .filter((p) => p.status === 'Fazendo' && p.id !== except)
      .map((project) => ({
        project,
        need: project.mats.filter((m) => this.find(m)?.id === id).reduce((a, m) => a + m.need, 0),
      }))
      .filter((x) => x.need > 0);
  }

  held(id: string, except?: string): number {
    return this.users(id, except).reduce((a, x) => a + x.need, 0);
  }

  free(m: Material, except?: string): number {
    return Math.max(0, m.have - this.held(m.id, except));
  }

  /** Quanto falta de um material para este projeto */
  short(item: ProjectMaterial, project: Project): number {
    const m = this.find(item);
    return Math.max(0, item.need - (m ? this.free(m, project.id) : 0));
  }

  /** Quantos materiais faltam; null quando a receita ainda não tem materiais */
  missing(project: Project): number | null {
    if (project.status === 'Concluído') return 0;
    if (!project.mats.length) return null;
    return project.mats.filter((m) => this.short(m, project) > 0).length;
  }

  /** "1 em Touca mostarda" ou "3 em 2 projetos" */
  usersText(id: string, except?: string): string {
    const users = this.users(id, except);
    if (!users.length) return '';
    const total = users.reduce((a, x) => a + x.need, 0);
    return `${total} em ${users.length === 1 ? users[0].project.name : `${users.length} projetos`}`;
  }

  cost(project: Project): number | null {
    const total = project.mats.reduce((a, m) => a + m.price, 0);
    return total > 0 ? total : null;
  }

  /** Desconta (ou devolve) as linhas e os tecidos de um projeto concluído */
  spend(project: Project): void {
    const sign = project.spent ? 1 : -1;
    const used = new Map<string, number>();
    for (const item of project.mats) {
      const m = this.find(item);
      if (m && this.isConsumed(m)) used.set(m.id, (used.get(m.id) ?? 0) + item.need);
    }
    this.store.change({
      materials: this.store
        .materials()
        .map((m) =>
          used.has(m.id) ? { ...m, have: Math.max(0, m.have + sign * used.get(m.id)!) } : m,
        ),
      projects: this.store
        .projects()
        .map((p) => (p.id === project.id ? { ...p, spent: !p.spent } : p)),
    });
  }

  /** Põe itens na lista de compras do artesanato, criando a lista se preciso */
  shop(craftId: string, names: string[]): void {
    const lists = this.store.lists();
    const target = lists.find((l) => l.craftId === craftId && /comprar/i.test(l.title));
    const items = names
      .filter((n) => !target?.items.some((i) => fold(i.text) === fold(n) && !i.done))
      .map((text) => ({ id: crypto.randomUUID(), text, done: false }));
    this.store.change({
      lists: target
        ? lists.map((l) => (l === target ? { ...l, items: [...l.items, ...items] } : l))
        : [...lists, { id: crypto.randomUUID(), craftId, title: 'Para comprar', items }],
    });
  }

  inShoppingList(craftId: string, name: string): boolean {
    return this.store
      .lists()
      .some(
        (l) =>
          l.craftId === craftId &&
          /comprar/i.test(l.title) &&
          l.items.some((i) => !i.done && fold(i.text) === fold(name)),
      );
  }
}
