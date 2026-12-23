import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { CraftField, CustomCraft, FieldType } from '../../../../shared/models';
import { CRAFT_COLORS, CRAFT_ICONS, Craft, fieldOptions, inkFor } from '../../core/catalog';
import { Store } from '../../core/store';
import { fold, newId, splitOptions } from '../../core/text';
import { Toast } from '../../core/toast';
import { CraftIcon } from '../../ui/craft-icon';
import { Icon } from '../../ui/icon';
import { Select } from '../../ui/select';
import { Shell } from '../../ui/shell';

const TYPES: FieldType[] = ['Texto', 'Número', 'Lista de opções', 'Sim ou não'];
/** Campos prontos para copiar dos artesanatos iniciais */
const COPIES: Record<string, CraftField[]> = {
  'Tricô e crochê': [
    {
      name: 'Weight da linha',
      type: 'Lista de opções',
      extra: 'Lace, Fingering, Sport, DK, Worsted, Aran, Bulky, Super bulky',
    },
    { name: 'Gauge em 10 cm', type: 'Texto', extra: '' },
    { name: 'Tamanho da agulha', type: 'Número', extra: 'mm' },
  ],
  'Ponto cruz': [
    {
      name: 'Tecido',
      type: 'Lista de opções',
      extra: 'Etamine (Aida), Linho, Tecido de trama regular',
    },
    { name: 'Contagem do tecido', type: 'Número', extra: 'ct' },
    { name: 'Largura', type: 'Número', extra: 'pontos' },
    { name: 'Altura', type: 'Número', extra: 'pontos' },
    { name: 'Quantas cores', type: 'Número', extra: '' },
  ],
};
const blank = (): CustomCraft => ({
  id: newId(),
  name: '',
  color: CRAFT_COLORS[0][1],
  icon: CRAFT_ICONS[0][1],
  cats: ['Decoração para casa', 'Presente'],
  sizes: false,
  fields: [],
});

/** Cria ou edita um artesanato além dos três iniciais */
@Component({
  selector: 'app-craft-form',
  imports: [Shell, Select, Icon, CraftIcon, RouterLink],
  templateUrl: './craft-form.html',
  styleUrl: './craft-form.css',
})
export class CraftForm {
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  readonly craft = input<string>();

  protected readonly types = TYPES;
  protected readonly colors = CRAFT_COLORS;
  protected readonly icons = CRAFT_ICONS;
  protected readonly copies = Object.keys(COPIES);
  protected readonly draft = signal<CustomCraft>(blank());
  protected readonly error = signal('');
  protected readonly confirming = signal(false);
  protected readonly editing = computed(() =>
    this.store.customCrafts().find((c) => c.id === this.craft()),
  );
  protected readonly ink = computed(() => inkFor(this.draft().color));
  protected readonly preview = computed<Craft>(() => ({
    id: 'previa',
    name: this.draft().name,
    color: this.draft().color,
    custom: this.draft(),
  }));
  protected readonly previewFields = computed(() => [
    {
      label: 'Categoria',
      options: this.draft().cats.length ? this.draft().cats : ['Sem categoria'],
    },
    ...this.draft()
      .fields.filter((f) => f.name.trim())
      .map((f) => ({
        label: f.name + (f.type === 'Número' && f.extra ? ` (${f.extra})` : ''),
        options: fieldOptions(f),
      })),
  ]);
  protected readonly removing = computed(
    () => this.store.projects().filter((p) => p.craftId === this.draft().id).length,
  );

  constructor() {
    effect(() => {
      this.craft();
      untracked(() => this.draft.set(structuredClone(this.editing()) ?? blank()));
    });
  }

  protected put(patch: Partial<CustomCraft>): void {
    this.draft.update((d) => ({ ...d, ...patch }));
    this.error.set('');
    this.confirming.set(false);
  }
  protected addCat(field: HTMLInputElement): void {
    const name = field.value.trim();
    if (name && !this.draft().cats.some((c) => fold(c) === fold(name)))
      this.put({ cats: [...this.draft().cats, name] });
    field.value = '';
  }
  protected removeCat(name: string): void {
    this.put({ cats: this.draft().cats.filter((c) => c !== name) });
  }
  protected copy(from: string): void {
    const kept = this.draft().fields.filter((f) => f.name.trim());
    this.put({
      fields: [
        ...kept,
        ...COPIES[from].filter((f) => !kept.some((k) => fold(k.name) === fold(f.name))),
      ],
    });
  }
  protected addField(): void {
    this.put({ fields: [...this.draft().fields, { name: '', type: 'Texto', extra: '' }] });
  }
  protected setField(index: number, patch: Partial<CraftField>): void {
    this.put({ fields: this.draft().fields.map((f, i) => (i === index ? { ...f, ...patch } : f)) });
  }
  protected removeField(index: number): void {
    this.put({ fields: this.draft().fields.filter((_, i) => i !== index) });
  }
  protected up(index: number): void {
    const fields = [...this.draft().fields];
    [fields[index - 1], fields[index]] = [fields[index], fields[index - 1]];
    this.put({ fields });
  }

  protected save(): void {
    const d = this.draft();
    const name = d.name.trim();
    const fields = d.fields.map((f) => ({ ...f, name: f.name.trim() })).filter((f) => f.name);
    const empty = fields.find((f) => f.type === 'Lista de opções' && !splitOptions(f.extra).length);
    const twice = fields.find((f, i) => fields.findIndex((g) => fold(g.name) === fold(f.name)) < i);
    const error = !name
      ? 'Escreva o nome do artesanato'
      : this.store.crafts().some((c) => c.id !== d.id && fold(c.name) === fold(name))
        ? 'Já existe um artesanato com esse nome'
        : !d.cats.length
          ? 'Adicione pelo menos uma categoria'
          : empty
            ? `Escreva as opções de ${empty.name}`
            : twice
              ? `O campo ${twice.name} está repetido`
              : '';
    if (error) return this.error.set(error);

    const old = this.editing();
    const craft = { ...d, name, fields };
    // Campo que só mudou de nome leva o que já estava preenchido nas receitas
    const renamed =
      old && old.fields.length === fields.length
        ? old.fields
            .map((f, i) => [f.name, fields[i].name])
            .filter(([a, b]) => a !== b && !fields.some((f) => f.name === a))
        : [];
    this.store.change({
      crafts: old
        ? this.store.customCrafts().map((c) => (c.id === d.id ? craft : c))
        : [...this.store.customCrafts(), craft],
      ...(renamed.length && {
        projects: this.store
          .projects()
          .map((p) =>
            p.craftId === d.id
              ? {
                  ...p,
                  details: Object.fromEntries(
                    Object.entries(p.details).map(([k, v]) => [
                      renamed.find(([a]) => a === k)?.[1] ?? k,
                      v,
                    ]),
                  ),
                }
              : p,
          ),
      }),
    });
    this.toast.show(`${name} foi salvo.`, false);
    void this.router.navigate(['/a', d.id]);
  }

  protected remove(): void {
    if (!this.confirming()) return this.confirming.set(true);
    const { id, name } = this.draft();
    const { [id]: _, ...boards } = this.store.boards();
    this.store.change({
      crafts: this.store.customCrafts().filter((c) => c.id !== id),
      projects: this.store.projects().filter((p) => p.craftId !== id),
      lists: this.store.lists().filter((l) => l.craftId !== id),
      inbox: this.store.inbox().map((i) => (i.craftId === id ? { ...i, craftId: 'trico' } : i)),
      materials: this.store.materials().map((m) => ({ ...m, use: m.use.filter((u) => u !== id) })),
      boards,
    });
    this.toast.show(`${name} foi excluído.`);
    void this.router.navigate(['/']);
  }
}
