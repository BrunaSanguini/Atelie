import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Material, MaterialType, YarnFormat } from '../../../../shared/models';
import { MATERIAL_ICONS, NO_WEIGHT, WEIGHTS, inkFor, isYarn } from '../../core/catalog';
import { Inventory } from '../../core/inventory';
import { Store, photoUrl } from '../../core/store';
import { br, fold, newId, toNumber } from '../../core/text';
import { Toast } from '../../core/toast';
import { pickedFiles } from '../../ui/files';
import { Icon } from '../../ui/icon';
import { Select } from '../../ui/select';
import { Shell } from '../../ui/shell';
import { Tabs } from '../../ui/tabs';

/** O formulário guarda os números como texto, para aceitar vírgula enquanto se digita */
type Draft = Omit<Material, 'have' | 'meters' | 'grams' | 'fiber'> & {
  have: string;
  meters: string;
  grams: string;
  fiber: Record<string, string>;
};

interface FormField {
  key:
    | 'name'
    | 'brand'
    | 'color'
    | 'code'
    | 'lot'
    | 'format'
    | 'weight'
    | 'meters'
    | 'grams'
    | 'have'
    | 'unit'
    | 'swatch';
  label: string;
  hint?: string;
  options?: string[];
  kind?: 'number' | 'color';
}

const TYPES: MaterialType[] = ['Linha', 'Agulha', 'Tecido', 'Outro'];
const KINDS: Record<string, MaterialType> = {
  Linhas: 'Linha',
  Agulhas: 'Agulha',
  Tecidos: 'Tecido',
  Outros: 'Outro',
};
const ALL_KINDS = 'Todos os tipos';
const ALL_WEIGHTS = 'Todos os weights';
const TO_BUY = 'comprar';
const NO_COLOR = '#383838';

@Component({
  selector: 'app-materials',
  imports: [Shell, Tabs, Select, Icon, RouterLink],
  templateUrl: './materials.html',
  styleUrl: './materials.css',
})
export class Materials {
  private readonly store = inject(Store);
  private readonly inventory = inject(Inventory);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  private readonly formBox = viewChild<ElementRef<HTMLElement>>('formBox');

  readonly craft = input<string>();
  /** Material a editar (chegada pela busca) */
  readonly item = input<string>();
  readonly v = input<string>();
  /** Cadastro pedido por uma receita: id do projeto e nome do material */
  readonly ligar = input<string>();
  readonly nome = input<string>();

  protected readonly photoUrl = photoUrl;
  protected readonly icons = MATERIAL_ICONS;
  protected readonly inkFor = inkFor;
  protected readonly types = TYPES.map((t) => ({ id: t, label: t }));
  protected readonly kinds = [ALL_KINDS, ...Object.keys(KINDS)];
  protected readonly weights = [ALL_WEIGHTS, ...WEIGHTS];
  protected readonly crafts = this.store.crafts;

  protected readonly filter = linkedSignal(() => this.craft() ?? '');
  protected readonly kind = signal(ALL_KINDS);
  protected readonly weight = signal(ALL_WEIGHTS);
  protected readonly query = signal('');
  protected readonly draft = signal<Draft | null>(null);
  protected readonly editing = signal(false);
  protected readonly error = signal('');
  /** Receita que recebeu o material recém-cadastrado */
  protected readonly linked = signal<{ id: string; name: string } | null>(null);

  constructor() {
    effect(() => {
      this.v();
      const id = this.item();
      const project = this.ligar();
      untracked(() => {
        const material = this.store.materials().find((m) => m.id === id);
        if (material) this.edit(material);
        else if (project) this.draftFor(this.nome() ?? '', project);
      });
    });
  }

  // ---------------------------------------------------------------- tabela

  private readonly base = computed(() => {
    const words = fold(this.query()).split(/\s+/).filter(Boolean);
    const type = KINDS[this.kind()];
    return this.store
      .materials()
      .filter(
        (m) =>
          (!type || m.type === type) &&
          (this.weight() === ALL_WEIGHTS || (m.type === 'Linha' && m.weight === this.weight())),
      )
      .filter((m) => {
        const text = fold(
          [
            m.name,
            m.brand,
            m.color,
            m.code,
            m.lot,
            m.type === 'Linha' ? `${m.weight} ${Object.keys(m.fiber).join(' ')}` : '',
          ].join(' '),
        );
        return words.every((w) => text.includes(w));
      });
  });
  protected readonly filters = computed(() =>
    [
      { id: '', label: 'Todos' },
      ...this.crafts().map((c) => ({ id: c.id, label: c.name })),
      { id: TO_BUY, label: 'Falta comprar' },
    ].map((f) => ({
      ...f,
      label: `${f.label} ${this.base().filter((m) => this.matches(m, f.id)).length}`,
    })),
  );
  protected readonly rows = computed(() =>
    this.base()
      .filter((m) => this.matches(m, this.filter()))
      .map((m) => {
        const yarn = m.type === 'Linha';
        const free = m.have - this.inventory.held(m.id);
        return {
          m,
          code: yarn
            ? [m.code && `Código ${m.code}`, m.lot && `lote ${m.lot}`].filter(Boolean).join(', ')
            : '',
          detail: yarn
            ? m.weight === NO_WEIGHT
              ? m.format
              : `${m.weight}, ${m.format.toLowerCase()}`
            : m.type === 'Outro'
              ? ''
              : m.type,
          fiber: yarn ? fiberText(m.fiber) : '',
          unit: this.inventory.unit(m, m.have),
          size: yarn
            ? [m.meters && `${br(m.meters * m.have)} m`, m.grams && `${br(m.grams * m.have)} g`]
                .filter(Boolean)
                .join(', ')
            : '',
          free,
          freeText: free < 0 ? `Falta ${br(-free)}` : br(free),
          users: this.inventory.usersText(m.id),
          use: m.use
            .map((id) => this.store.craft(id)?.name)
            .filter(Boolean)
            .join(', '),
        };
      }),
  );
  protected readonly note = computed(() =>
    this.rows().length
      ? 'Clique em um material para editar. Livre é o que sobra depois de separar o material dos projetos em andamento.'
      : this.store.materials().length
        ? 'Nenhum material encontrado. Mude o filtro ou cadastre um novo.'
        : 'Nenhum material ainda. Cadastre suas linhas e agulhas para a receita avisar o que falta comprar.',
  );

  private matches(m: Material, filter: string): boolean {
    if (filter === TO_BUY) return m.have < this.inventory.held(m.id);
    return !filter || m.use.includes(filter);
  }
  protected add(m: Material, by: number): void {
    this.store.updateMaterial(m.id, { have: Math.max(0, m.have + by) }, 'have');
  }

  // ---------------------------------------------------------------- formulário

  protected readonly fields = computed<FormField[]>(() => {
    const d = this.draft();
    const options = this.store.preferences().options;
    if (!d) return [];
    const unit = d.format.toLowerCase();
    if (d.type === 'Linha') {
      return [
        { key: 'format', label: 'Formato', options: ['Novelo', 'Cone', 'Meada'] },
        { key: 'brand', label: 'Marca', hint: 'Nome da marca' },
        { key: 'name', label: 'Modelo da linha', hint: 'Nome do modelo' },
        { key: 'color', label: 'Cor', hint: 'Ex.: Mostarda' },
        { key: 'code', label: 'Código da cor', hint: 'Ex.: 207' },
        { key: 'lot', label: 'Lote de tingimento', hint: 'Está no rótulo' },
        { key: 'weight', label: 'Weight', options: [...WEIGHTS, NO_WEIGHT] },
        { key: 'meters', label: `Metros por ${unit}`, hint: 'Ex.: 105', kind: 'number' },
        { key: 'grams', label: `Gramas por ${unit}`, hint: 'Ex.: 50', kind: 'number' },
        { key: 'have', label: 'Unidades que tenho', kind: 'number' },
        { key: 'swatch', label: 'Cor na tabela', kind: 'color' },
      ];
    }
    return [
      {
        key: 'name',
        label: 'Nome',
        hint: d.type === 'Agulha' ? 'Ex.: Agulha circular' : 'Nome do material',
      },
      { key: 'brand', label: 'Marca', hint: 'Opcional' },
      {
        Agulha: { key: 'color' as const, label: 'Tamanho', hint: 'Ex.: 4 mm, 40 cm' },
        Tecido: { key: 'color' as const, label: 'Cor e contagem', hint: 'Ex.: Cru, 14 ct' },
        Outro: { key: 'color' as const, label: 'Cor ou medida', hint: 'Ex.: Azul' },
      }[d.type],
      { key: 'have', label: 'Quantidade', kind: 'number' },
      { key: 'unit', label: 'Unidade', options: options.units },
    ];
  });
  protected readonly brands = computed(() => [
    ...new Set([
      ...this.store.preferences().options.brands,
      ...this.store
        .materials()
        .map((m) => m.brand)
        .filter(Boolean),
    ]),
  ]);
  protected readonly fibers = computed(() => {
    const picked = this.draft()?.fiber ?? {};
    const names = [
      ...new Set([...this.store.preferences().options.fibers, ...Object.keys(picked)]),
    ];
    return names.map((name) => ({ name, on: name in picked, value: picked[name] ?? '' }));
  });
  private readonly fiberSum = computed(() =>
    Object.values(this.draft()?.fiber ?? {}).reduce((a, v) => a + toNumber(v), 0),
  );
  protected readonly fiberError = computed(
    () => Object.keys(this.draft()?.fiber ?? {}).length > 0 && this.fiberSum() !== 100,
  );
  protected readonly fiberNote = computed(() => {
    const fiber = this.draft()?.fiber ?? {};
    if (!Object.keys(fiber).length) return 'Escolha uma ou mais';
    return this.fiberError()
      ? `A soma está em ${br(this.fiberSum())}%, precisa dar 100%`
      : fiberText(numbers(fiber));
  });
  protected readonly total = computed(() => {
    const d = this.draft();
    if (d?.type !== 'Linha') return '';
    const n = toNumber(d.have);
    const parts = [
      toNumber(d.meters) && `${br(toNumber(d.meters) * n)} m`,
      toNumber(d.grams) && `${br(toNumber(d.grams) * n)} g`,
    ].filter(Boolean);
    return n && parts.length
      ? `Total: ${parts.join(' e ')} em ${br(n)} ${this.inventory.unit(d, n)}`
      : '';
  });

  protected put(patch: Partial<Draft>): void {
    this.draft.update((d) => d && { ...d, ...patch });
    this.error.set('');
  }
  protected set(key: FormField['key'], value: string): void {
    this.put({ [key]: value } as Partial<Draft>);
  }
  protected setType(type: string): void {
    const use = this.draft()?.use ?? [];
    this.put({
      type: type as MaterialType,
      unit: type === 'Tecido' ? 'metro' : 'unidade',
      use: use.length || type !== 'Linha' ? use : ['trico', 'croche'],
    });
  }
  protected toggleFiber(name: string): void {
    const fiber = { ...this.draft()?.fiber };
    if (name in fiber) delete fiber[name];
    else fiber[name] = String(Math.max(0, 100 - this.fiberSum()));
    this.put({ fiber });
  }
  protected setFiber(name: string, value: string): void {
    this.put({ fiber: { ...this.draft()?.fiber, [name]: value } });
  }
  protected toggleUse(id: string): void {
    const use = this.draft()?.use ?? [];
    this.put({ use: use.includes(id) ? use.filter((x) => x !== id) : [...use, id] });
  }
  protected async setPhoto(event: Event): Promise<void> {
    const file = pickedFiles(event)[0];
    if (file) this.put({ photo: (await this.store.addFile(file)).id });
  }

  protected openNew(): void {
    const craft = this.craft();
    this.open(
      blank('Linha', craft ? (isYarn(craft) ? ['trico', 'croche'] : [craft]) : ['trico', 'croche']),
      false,
    );
  }
  protected edit(m: Material): void {
    this.open(
      {
        ...m,
        have: text(m.have),
        meters: text(m.meters),
        grams: text(m.grams),
        fiber: Object.fromEntries(Object.entries(m.fiber).map(([k, x]) => [k, text(x)])),
      },
      true,
    );
  }
  protected close(): void {
    this.draft.set(null);
    this.error.set('');
    if (this.ligar() || this.item()) void this.router.navigate([], { queryParams: {} });
  }
  private open(draft: Draft, editing: boolean): void {
    this.linked.set(null);
    this.error.set('');
    this.editing.set(editing);
    this.draft.set(draft);
    setTimeout(() => this.formBox()?.nativeElement.scrollIntoView({ block: 'nearest' }));
  }

  /** Adivinha o tipo pelo nome que estava na receita */
  private draftFor(name: string, projectId: string): void {
    const project = this.store.project(projectId);
    const type: MaterialType = /agulha/i.test(name)
      ? 'Agulha'
      : /etamine|tecido|linho/i.test(name)
        ? 'Tecido'
        : /l[ãa]\b|algod|fio|linha|meada|novelo/i.test(name)
          ? 'Linha'
          : 'Outro';
    const comma = name.indexOf(', ');
    this.open(
      {
        ...blank(type, project ? [project.craftId] : []),
        name: comma > 0 ? name.slice(0, comma) : name,
        color: comma > 0 ? name.slice(comma + 2) : '',
        weight: WEIGHTS.find((w) => fold(name).includes(fold(w))) ?? 'DK',
      },
      false,
    );
  }

  protected save(): void {
    const d = this.draft();
    if (!d) return;
    const yarn = d.type === 'Linha';
    const error = !d.name.trim()
      ? yarn
        ? 'Escreva o modelo da linha'
        : 'Escreva o nome do material'
      : yarn && this.fiberError()
        ? 'As fibras precisam somar 100%'
        : !d.use.length
          ? 'Marque em qual artesanato ele é usado'
          : '';
    if (error) return this.error.set(error);

    const id = this.editing() ? d.id : newId();
    const material: Material = {
      ...d,
      id,
      name: d.name.trim(),
      have: toNumber(d.have),
      meters: toNumber(d.meters),
      grams: toNumber(d.grams),
      fiber: yarn ? numbers(d.fiber) : {},
    };
    const all = this.store.materials();
    const project = this.editing() ? undefined : this.store.project(this.ligar() ?? '');
    const wanted = this.nome();
    this.store.change({
      materials: this.editing() ? all.map((m) => (m.id === id ? material : m)) : [material, ...all],
      ...(project && {
        projects: this.store
          .projects()
          .map((p) =>
            p === project
              ? {
                  ...p,
                  mats: p.mats.map((m) =>
                    m.name === wanted
                      ? { ...m, materialId: id, name: this.inventory.label(material) }
                      : m,
                  ),
                }
              : p,
          ),
      }),
    });
    this.draft.set(null);
    this.linked.set(project ? { id: project.id, name: project.name } : null);
    if (this.ligar() || this.item()) void this.router.navigate([], { queryParams: {} });
  }
  protected remove(): void {
    const d = this.draft();
    if (!d) return;
    this.store.change({ materials: this.store.materials().filter((m) => m.id !== d.id) });
    this.toast.show(`${d.name} foi excluído.`);
    this.close();
  }
}

function blank(type: MaterialType, use: string[]): Draft {
  return {
    id: '',
    type,
    name: '',
    brand: '',
    color: '',
    code: '',
    lot: '',
    format: 'Novelo' as YarnFormat,
    weight: 'DK',
    fiber: {},
    meters: '',
    grams: '',
    have: '1',
    unit: type === 'Tecido' ? 'metro' : 'unidade',
    use,
    photo: null,
    swatch: NO_COLOR,
  };
}
function text(n: number): string {
  return n ? String(n).replace('.', ',') : n === 0 ? '0' : '';
}
function numbers(fiber: Record<string, string>): Record<string, number> {
  return Object.fromEntries(Object.entries(fiber).map(([k, v]) => [k, toNumber(v)]));
}
function fiberText(fiber: Record<string, number>): string {
  return Object.entries(fiber)
    .map(([name, n]) => `${br(n)}% ${name.toLowerCase()}`)
    .join(', ');
}
