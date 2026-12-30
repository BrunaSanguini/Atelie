import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type {
  FileRef,
  Project,
  ProjectMaterial,
  Status,
  Step,
  ThreadColor,
} from '../../../../shared/models';
import {
  KINDS,
  STATUSES,
  detailFields,
  effectiveCount,
  isBase,
  isCross,
  isYarn,
} from '../../core/catalog';
import { needleSize } from '../../core/reference';
import { Inventory } from '../../core/inventory';
import { Store, photoUrl } from '../../core/store';
import { br, count, fold, money, newId, toNumber } from '../../core/text';
import { Toast } from '../../core/toast';
import { pickedFiles } from '../../ui/files';
import { Icon } from '../../ui/icon';
import { MultiSelect } from '../../ui/multi-select';
import { Select } from '../../ui/select';
import { Shell } from '../../ui/shell';

/** Página da receita: uma só para qualquer artesanato */
@Component({
  selector: 'app-recipe',
  imports: [Shell, Select, MultiSelect, Icon, RouterLink],
  templateUrl: './recipe.html',
  styleUrl: './recipe.css',
})
export class Recipe {
  private readonly store = inject(Store);
  private readonly inventory = inject(Inventory);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  readonly id = input.required<string>();

  protected readonly photoUrl = photoUrl;
  protected readonly statuses = STATUSES;
  protected readonly project = computed(() => this.store.project(this.id()));
  protected readonly craft = computed(() => this.store.craft(this.project()?.craftId));
  protected readonly yarn = computed(() => isYarn(this.craft()?.id ?? ''));
  protected readonly cross = computed(() => isCross(this.craft()?.id ?? ''));
  protected readonly hasAssistant = computed(() => isBase(this.craft()?.id ?? ''));
  protected readonly newHex = signal('#7FA7C9');
  protected readonly photoIndex = signal(0);
  protected readonly photo = computed(() => {
    const all = this.project()?.photos ?? [];
    return all[this.photoIndex()] ?? all[0];
  });

  constructor() {
    effect(() => {
      this.id();
      this.photoIndex.set(0);
    });
  }

  protected patch(patch: Partial<Project>, group = ''): void {
    this.store.updateProject(this.id(), patch, group);
  }

  // ---------------------------------------------------------------- topo

  protected readonly credit = computed(() => {
    const p = this.project();
    return [p?.recipe !== p?.name && p?.recipe, p?.designer && `por ${p.designer}`]
      .filter(Boolean)
      .join(', ');
  });
  protected readonly fileNote = computed(() => {
    const p = this.project();
    if (p?.own === 'Comprar') return 'Falta comprar a receita';
    if (p?.own === 'Baixar grátis') return 'Falta baixar a receita, é de graça';
    return p?.files.length ? '' : 'Nenhum arquivo enviado';
  });
  protected setStatus(status: Status): void {
    this.patch({ status });
  }
  protected async addPhotos(event: Event): Promise<void> {
    const saved = await Promise.all(pickedFiles(event).map((f) => this.store.addFile(f)));
    if (!saved.length) return;
    const photos = [...(this.project()?.photos ?? []), ...saved];
    this.patch({ photos });
    this.photoIndex.set(photos.length - 1);
  }
  protected removePhoto(photo: FileRef): void {
    this.patch({ photos: this.project()!.photos.filter((f) => f.id !== photo.id) });
    this.photoIndex.set(0);
  }
  protected async addFiles(event: Event): Promise<void> {
    const saved = await Promise.all(pickedFiles(event).map((f) => this.store.addFile(f)));
    if (saved.length)
      this.patch({ files: [...(this.project()?.files ?? []), ...saved], own: 'Tenho' });
  }
  protected removeFile(file: FileRef): void {
    this.patch({ files: this.project()!.files.filter((f) => f.id !== file.id) });
  }
  protected async open(file: FileRef): Promise<void> {
    const error = await window.atelie.openFile(file.id);
    if (error) this.toast.show(error, false);
  }
  protected remove(): void {
    const p = this.project();
    if (!p) return;
    this.store.change({ projects: this.store.projects().filter((x) => x.id !== p.id) });
    this.toast.show(`${p.name || 'O projeto'} foi excluído.`);
    void this.router.navigate(['/a', p.craftId, 'projetos']);
  }

  // ---------------------------------------------------------------- passos e carreiras

  /** Só existe em tricô e crochê */
  private readonly stepTo = viewChild<ElementRef<HTMLInputElement>>('stepTo');
  protected addStep(title: HTMLInputElement, text: HTMLInputElement): void {
    const to = this.stepTo()?.nativeElement;
    const p = this.project();
    if (!p || !title.value.trim()) return title.focus();
    const row = Math.round(toNumber(to?.value));
    this.patch({
      steps: [
        ...p.steps,
        { id: newId(), title: title.value.trim(), text: text.value.trim(), to: row, done: false },
      ],
      rows: Math.max(p.rows, row),
    });
    title.value = text.value = '';
    if (to) to.value = '';
    title.focus();
  }
  protected setStep(step: Step, patch: Partial<Step>): void {
    this.patch(
      { steps: this.project()!.steps.map((s) => (s.id === step.id ? { ...s, ...patch } : s)) },
      'text' in patch || 'title' in patch ? step.id : '',
    );
  }
  protected removeStep(step: Step): void {
    this.patch({ steps: this.project()!.steps.filter((s) => s.id !== step.id) });
  }
  protected addRow(by: number): void {
    const p = this.project()!;
    const row = Math.max(0, p.row + by);
    this.patch({ row: p.rows ? Math.min(p.rows, row) : row }, 'row');
  }
  protected setRows(value: string): void {
    this.patch({ rows: Math.round(toNumber(value)) }, 'rows');
  }
  protected readonly phase = computed(() => {
    const p = this.project();
    if (!p) return '';
    if (p.rows && p.row >= p.rows) return 'Todas as carreiras feitas';
    const step = p.steps
      .filter((s) => s.to)
      .sort((a, b) => a.to - b.to)
      .find((s) => p.row < s.to);
    return step ? `Agora: ${step.title}` : '';
  });

  // ---------------------------------------------------------------- ponto cruz

  protected readonly progress = computed(() => {
    const colors = this.project()?.colors ?? [];
    const total = colors.reduce((a, c) => a + c.total, 0);
    const done = colors.reduce((a, c) => a + Math.min(c.done, c.total), 0);
    const percent = total ? Math.floor((done / total) * 100) : 0;
    return {
      percent,
      text: total
        ? `${percent}%, ${br(done)} de ${count(total, 'ponto', 'pontos')}`
        : 'Adicione as cores do gráfico',
    };
  });
  protected setColor(color: ThreadColor, patch: Partial<ThreadColor>): void {
    this.patch(
      { colors: this.project()!.colors.map((c) => (c.id === color.id ? { ...c, ...patch } : c)) },
      'done' in patch ? color.id : '',
    );
  }
  protected setDone(color: ThreadColor, value: string): void {
    this.setColor(color, { done: Math.min(color.total, Math.round(toNumber(value))) });
  }
  protected removeColor(color: ThreadColor): void {
    this.patch({ colors: this.project()!.colors.filter((c) => c.id !== color.id) });
  }
  protected addColor(name: HTMLInputElement, points: HTMLInputElement): void {
    const total = Math.round(toNumber(points.value.replace(/\.(?=\d{3}\b)/g, '')));
    if (!name.value.trim()) return name.focus();
    if (!total) return points.focus();
    // "Vermelho 321" → nome e código
    const parts = name.value.trim().match(/^(.*?)\s+(\d+)$/);
    this.patch({
      colors: [
        ...this.project()!.colors,
        {
          id: newId(),
          name: parts?.[1] ?? name.value.trim(),
          code: parts?.[2] ?? '',
          hex: this.newHex(),
          total,
          done: 0,
        },
      ],
    });
    name.value = points.value = '';
    name.focus();
  }

  // ---------------------------------------------------------------- ficha

  protected readonly needleSize = needleSize;
  protected readonly needleSizes = computed(() =>
    this.inventory.needleSizes(this.craft()?.id ?? ''),
  );
  protected readonly fields = computed(() => {
    const p = this.project();
    const craft = this.craft();
    if (!p || !craft) return [];
    const own = (
      key: 'cat' | 'kind' | 'recipe' | 'designer' | 'pattern' | 'own',
      label: string,
      options?: string[],
    ) => ({
      key,
      label,
      options,
      value: p[key] as string,
      detail: false,
      hint: '',
      needles: false,
    });
    const cats = craft.custom?.cats ?? Object.keys(KINDS);
    return [
      own('cat', 'Categoria', cats),
      ...(craft.custom ? [] : [own('kind', 'Tipo de peça', KINDS[p.cat] ?? ['Outro'])]),
      own('recipe', 'Nome da receita'),
      own('designer', 'Designer'),
      own('pattern', 'Padrão'),
      ...detailFields(craft).map((f) => ({
        key: f.key,
        label: f.label,
        options: f.options && ['', ...f.options],
        value: p.details[f.key] ?? '',
        detail: true,
        hint: f.hint ?? '',
        needles: !!f.needles,
      })),
      own('own', 'Receita', ['Tenho', 'Comprar', 'Baixar grátis']),
    ];
  });
  protected setField(field: { key: string; detail: boolean }, value: string): void {
    const p = this.project()!;
    if (field.detail) this.patch({ details: { ...p.details, [field.key]: value } }, field.key);
    else if (field.key === 'cat')
      this.patch({
        cat: value,
        kind: this.craft()?.custom ? value : (KINDS[value]?.[0] ?? 'Outro'),
      });
    else this.patch({ [field.key]: value } as Partial<Project>, field.key);
  }
  protected readonly sizeText = computed(() => {
    const d = this.project()?.details ?? {};
    const [w, h] = [toNumber(d['wide']), toNumber(d['high'])];
    if (!this.cross() || !w || !h) return '';
    const cm = (x: number) => br((x / effectiveCount(d['count'])) * 2.54);
    return `Tamanho do bordado: ${cm(w)} × ${cm(h)} cm`;
  });

  // ---------------------------------------------------------------- materiais

  protected readonly finished = computed(() => this.project()?.status === 'Concluído');
  protected readonly mats = computed(() => {
    const p = this.project();
    if (!p) return [];
    return p.mats.map((item) => {
      const m = this.inventory.find(item);
      const gap = this.finished() ? 0 : this.inventory.short(item, p);
      const taken = m && !this.finished() ? this.inventory.usersText(m.id, p.id) : '';
      return {
        item,
        name: m ? this.inventory.label(m) : item.name,
        unknown: !m && !this.finished(),
        gap,
        note: !m
          ? 'Não está na minha lista'
          : [`Tenho ${this.inventory.amount(m, m.have)}`, taken, gap && `falta ${br(gap)}`]
              .filter(Boolean)
              .join(', '),
        price: item.price ? money(item.price).slice(3) : '',
      };
    });
  });
  protected readonly lacking = computed(() => this.mats().filter((m) => m.gap));
  protected readonly matsText = computed(() => {
    const n = this.mats().length;
    if (!n) return 'Nada adicionado';
    if (this.finished()) return 'Projeto concluído';
    return this.lacking().length ? `Tenho ${n - this.lacking().length} de ${n}` : 'Tenho tudo';
  });
  protected readonly stock = computed(() =>
    this.store.materials().map((m) => this.inventory.label(m)),
  );
  protected readonly total = computed(() => {
    const c = this.project() && this.inventory.cost(this.project()!);
    return c ? money(c) : 'A definir';
  });
  protected readonly canSpend = computed(
    () =>
      this.finished() &&
      this.mats().some((x) => {
        const m = this.inventory.find(x.item);
        return m && this.inventory.isConsumed(m);
      }),
  );
  protected readonly allInList = computed(() =>
    this.lacking().every((m) => this.inventory.inShoppingList(this.project()!.craftId, m.name)),
  );

  protected addMaterial(field: HTMLInputElement): void {
    const name = field.value.trim();
    const p = this.project();
    if (!name || !p) return field.focus();
    field.value = '';
    const m = this.inventory.find({ name });
    if (p.mats.some((x) => fold(x.name) === fold(name) || (m && x.materialId === m.id))) return;
    this.patch({
      mats: [
        ...p.mats,
        { name: m ? this.inventory.label(m) : name, materialId: m?.id, need: 1, price: 0 },
      ],
    });
  }
  protected setMaterial(index: number, patch: Partial<ProjectMaterial>): void {
    this.patch({
      mats: this.project()!.mats.map((m, i) => (i === index ? { ...m, ...patch } : m)),
    });
  }
  protected removeMaterial(index: number): void {
    this.patch({ mats: this.project()!.mats.filter((_, i) => i !== index) });
  }
  protected readonly toNumber = toNumber;
  protected shop(): void {
    this.inventory.shop(
      this.project()!.craftId,
      this.lacking().map((m) => m.name),
    );
    this.toast.show('O que falta foi para a lista de compras.');
  }
  protected spend(): void {
    this.inventory.spend(this.project()!);
  }
}
