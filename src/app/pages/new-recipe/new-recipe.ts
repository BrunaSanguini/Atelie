import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { FileRef, Project, Size } from '../../../../shared/models';
import {
  CLOTHS,
  DetailField,
  KINDS,
  detailFields,
  effectiveCount,
  isCross,
  isYarn,
} from '../../core/catalog';
import { Inventory } from '../../core/inventory';
import { needleSize } from '../../core/reference';
import { newProject } from '../../core/projects';
import { Store, photoUrl } from '../../core/store';
import { br, fold, toNumber } from '../../core/text';
import { Toast } from '../../core/toast';
import { pickedFiles } from '../../ui/files';
import { Icon } from '../../ui/icon';
import { MultiSelect } from '../../ui/multi-select';
import { Select } from '../../ui/select';
import { Shell } from '../../ui/shell';
import { Tabs } from '../../ui/tabs';

/** O tecido mais comum já vem escolhido; o resto começa em branco */
const DEFAULTS: Record<string, string> = { cloth: CLOTHS[0], count: '14 ct' };

interface Link {
  /** Lista em que aparece: materiais ou ferramentas */
  tool: boolean;
  name: string;
  need: string;
  materialId?: string;
}

@Component({
  selector: 'app-new-recipe',
  imports: [Shell, Select, MultiSelect, Icon, Tabs, RouterLink],
  templateUrl: './new-recipe.html',
  styleUrl: './new-recipe.css',
})
export class NewRecipe {
  private readonly store = inject(Store);
  private readonly inventory = inject(Inventory);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  readonly craft = input.required<string>();
  /** Item de Para organizar que vira esta receita */
  readonly ideia = input<string>();

  protected readonly photoUrl = photoUrl;
  protected readonly name = signal('');
  protected readonly designer = signal('');
  protected readonly pattern = signal('');
  protected readonly cat = signal('');
  protected readonly kind = signal('');
  protected readonly own = signal('Sim');
  protected readonly price = signal('De graça');
  protected readonly details = signal<Record<string, string>>({});
  protected readonly sizes = signal<Size[]>([]);
  protected readonly photos = signal<FileRef[]>([]);
  protected readonly files = signal<FileRef[]>([]);
  protected readonly links = signal<Link[]>([]);
  protected readonly search = signal<{ tool: boolean; text: string; all: boolean }>({
    tool: false,
    text: '',
    all: false,
  });
  protected readonly error = signal('');

  protected readonly crafts = computed(() =>
    this.store.crafts().map((c) => ({ id: c.id, label: c.name })),
  );
  protected readonly item = computed(
    () => this.store.craft(this.craft()) ?? this.store.crafts()[0],
  );
  protected readonly yarn = computed(() => isYarn(this.item().id));
  protected readonly cross = computed(() => isCross(this.item().id));
  protected readonly cats = computed(() => this.item().custom?.cats ?? Object.keys(KINDS));
  protected readonly shownCat = computed(() =>
    this.cats().includes(this.cat()) ? this.cat() : this.cats()[0],
  );
  protected readonly kindOptions = computed(() =>
    this.item().custom ? [] : (KINDS[this.shownCat()] ?? ['Outro']),
  );
  protected readonly shownKind = computed(() =>
    this.kindOptions().includes(this.kind())
      ? this.kind()
      : (this.kindOptions()[0] ?? this.shownCat()),
  );
  /** Metros entram em Tamanhos, porque mudam de um para outro */
  protected readonly needleSize = needleSize;
  protected readonly needleSizes = computed(() => this.inventory.needleSizes(this.item().id));
  protected readonly fields = computed(() =>
    detailFields(this.item()).filter((f) => f.key !== 'meters'),
  );
  protected readonly hasSizes = computed(() => this.yarn() || !!this.item().custom?.sizes);

  constructor() {
    effect(() => {
      const idea = this.store.inbox().find((i) => i.id === untracked(this.ideia));
      if (!idea) return;
      untracked(() => {
        this.name.set(idea.text);
        if (idea.photo) this.photos.set([{ id: idea.photo, name: idea.text || 'Foto' }]);
      });
    });
  }

  protected valueOf(f: DetailField): string {
    return this.details()[f.key] ?? DEFAULTS[f.key] ?? '';
  }
  protected setDetail(key: string, value: string): void {
    this.details.update((d) => ({ ...d, [key]: value }));
  }
  protected pickCraft(id: string): void {
    void this.router.navigate(['/a', id, 'nova-receita'], { queryParamsHandling: 'preserve' });
  }

  // ---------------------------------------------------------------- tamanhos

  protected readonly embroidery = computed(() => {
    const d = this.details();
    const [w, h] = [toNumber(d['wide']), toNumber(d['high'])];
    if (!w || !h) return null;
    const count = effectiveCount(d['count'] ?? DEFAULTS['count']);
    const cm = (points: number, ct: number, border = 0) => br((points / ct) * 2.54 + border);
    return {
      size: `${cm(w, count)} × ${cm(h, count)} cm`,
      cut: `Com 5 cm de sobra de cada lado, corte ${cm(w, count, 10)} × ${cm(h, count, 10)} cm de tecido.`,
      others: [11, 14, 16, 18].map((ct) => ({ ct, size: `${cm(w, ct)} × ${cm(h, ct)} cm` })),
      count,
    };
  });
  protected addSize(): void {
    this.sizes.update((s) => [...s, { name: '', measure: '', meters: '' }]);
  }
  protected setSize(index: number, patch: Partial<Size>): void {
    this.sizes.update((s) => s.map((z, i) => (i === index ? { ...z, ...patch } : z)));
  }
  protected removeSize(index: number): void {
    this.sizes.update((s) => s.filter((_, i) => i !== index));
  }

  // ---------------------------------------------------------------- fotos e arquivos

  protected async addPhotos(event: Event): Promise<void> {
    const saved = await Promise.all(pickedFiles(event).map((f) => this.store.addFile(f)));
    this.photos.update((p) => [...p, ...saved]);
  }
  protected async addFiles(event: Event): Promise<void> {
    const saved = await Promise.all(pickedFiles(event).map((f) => this.store.addFile(f)));
    this.files.update((p) => [...p, ...saved]);
  }
  protected without(list: FileRef[], file: FileRef): FileRef[] {
    return list.filter((f) => f !== file);
  }

  // ---------------------------------------------------------------- materiais e ferramentas

  protected readonly groups = computed(() =>
    [
      { tool: false, title: 'Materiais', hint: 'Buscar na minha lista ou escrever um nome' },
      { tool: true, title: 'Ferramentas', hint: 'Ex.: agulha, tesoura, marcador' },
    ].map((g) => {
      const search = this.search();
      const text = search.tool === g.tool ? search.text : '';
      const showing = search.tool === g.tool && (search.all || !!text.trim());
      const rows = this.links()
        .filter((l) => l.tool === g.tool)
        .map((link) => {
          const m = this.inventory.find(link);
          const free = m ? this.inventory.free(m) : 0;
          const need = toNumber(link.need);
          const ok = !!m && free >= need;
          return {
            link,
            ok,
            unit: m ? this.inventory.unit(m, need) : 'unidades',
            note: !m
              ? 'Não está na minha lista'
              : ok
                ? `Tenho ${br(free)}`
                : `Tenho ${br(free)}, falta ${br(need - free)}`,
          };
        });
      const options = this.store
        .materials()
        .filter((m) => (g.tool ? m.type === 'Agulha' || m.type === 'Outro' : m.type !== 'Agulha'))
        .filter(
          (m) =>
            fold(this.inventory.label(m)).includes(fold(text)) &&
            !rows.some((r) => r.link.materialId === m.id),
        )
        .map((m) => {
          const free = this.inventory.free(m);
          return {
            id: m.id,
            name: this.inventory.label(m),
            have: free ? `Tenho ${this.inventory.amount(m, free)}` : 'Acabou',
          };
        });
      return {
        ...g,
        text,
        showing,
        rows,
        options,
        summary: rows.length
          ? `Tenho ${rows.filter((r) => r.ok).length} de ${rows.length}`
          : 'Nada adicionado',
      };
    }),
  );
  protected link(tool: boolean, name: string, materialId?: string): void {
    const known = this.links().some((l) => l.tool === tool && fold(l.name) === fold(name));
    if (name.trim() && !known)
      this.links.update((l) => [...l, { tool, name: name.trim(), need: '1', materialId }]);
    this.search.set({ tool, text: '', all: false });
  }
  protected enter(tool: boolean): void {
    const group = this.groups().find((g) => g.tool === tool)!;
    const only = group.options.length === 1 ? group.options[0] : undefined;
    this.link(tool, only?.name ?? group.text, only?.id);
  }
  protected setNeed(link: Link, need: string): void {
    this.links.update((l) => l.map((x) => (x === link ? { ...x, need } : x)));
  }
  protected unlink(link: Link): void {
    this.links.update((l) => l.filter((x) => x !== link));
  }

  // ---------------------------------------------------------------- salvar

  protected save(): void {
    const name = this.name().trim();
    if (!name) return this.error.set('Escreva o nome da receita');
    const sizes = this.sizes().filter((z) => z.name || z.measure || z.meters);
    const details = Object.fromEntries(this.fields().map((f) => [f.key, this.valueOf(f)]));
    if (sizes[0]?.meters) details['meters'] = sizes[0].meters;
    const project: Project = newProject(this.item().id, {
      name,
      recipe: name,
      designer: this.designer().trim(),
      cat: this.shownCat(),
      kind: this.shownKind(),
      pattern: this.pattern().trim(),
      own: this.own() === 'Sim' ? 'Tenho' : this.price() === 'Paga' ? 'Comprar' : 'Baixar grátis',
      details,
      sizes: this.hasSizes() ? sizes : [],
      photos: this.photos(),
      files: this.files(),
      mats: this.links().map((l) => ({
        name: l.name,
        materialId: l.materialId,
        need: toNumber(l.need) || 1,
        price: 0,
      })),
    });
    const inbox = this.store.inbox();
    this.store.change({
      projects: [...this.store.projects(), project],
      ...(this.ideia() && { inbox: inbox.filter((i) => i.id !== this.ideia()) }),
    });
    this.toast.show(`Receita salva em ${this.item().name}.`, false);
    void this.router.navigate(['/receita', project.id], { replaceUrl: true });
  }
}
