import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { ChatMessage } from '../../../../shared/models';
import { Assistant as AssistantService } from '../../core/assistant';
import {
  ALL_COLORS,
  CALCS_OF,
  CALC_FIELDS,
  CALC_LABELS,
  CalcField,
  CalcId,
  Values,
  solve,
} from '../../core/calculators';
import { BASE_CRAFTS, isBase, isCross } from '../../core/catalog';
import { Inventory } from '../../core/inventory';
import { newProject } from '../../core/projects';
import { Store } from '../../core/store';
import { toNumber } from '../../core/text';
import { Toast } from '../../core/toast';
import { Option, Select } from '../../ui/select';
import { Shell } from '../../ui/shell';
import { Tabs } from '../../ui/tabs';

type Field = Omit<CalcField, 'options'> & { options?: Option[] };

const TIPS: Record<string, string[]> = {
  trico: [
    'O que posso fazer com o que tenho?',
    'Touca para cabeça de 56 cm',
    'Diminuir 8 pontos em 112',
  ],
  croche: ['O que posso fazer com o que tenho?', 'Bola de 8 cm', 'Círculo de 20 cm em ponto alto'],
  'ponto-cruz': [
    'O que posso fazer com o que tenho?',
    'Gráfico de 100 x 140 pontos',
    'Quantas meadas para 3000 pontos?',
  ],
};
const HINTS: Record<string, string> = {
  trico: 'Pergunte sobre pontos, fios ou medidas',
  croche: 'Pergunte sobre voltas, correntes ou fios',
  'ponto-cruz': 'Pergunte sobre tecido, tamanho ou meadas',
};
const MAX_MESSAGES = 60;

@Component({
  selector: 'app-assistant',
  imports: [Shell, Tabs, Select, RouterLink],
  templateUrl: './assistant.html',
  styleUrl: './assistant.css',
})
export class Assistant {
  private readonly store = inject(Store);
  private readonly service = inject(AssistantService);
  private readonly inventory = inject(Inventory);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  private readonly box = viewChild<ElementRef<HTMLElement>>('messagesBox');

  readonly craft = input<string>();
  /** Projeto da conversa, vindo da página da receita */
  readonly projeto = input<string>();

  private readonly picked = signal<string>(BASE_CRAFTS[0].id);
  protected readonly craftId = computed(() => {
    const c = this.craft();
    return c && isBase(c) ? c : this.picked();
  });
  protected readonly crafts = BASE_CRAFTS.map((c) => ({ id: c.id, label: c.name }));
  protected readonly projectId = signal('');
  protected readonly project = computed(() => this.store.project(this.projectId()));
  protected readonly messages = signal<ChatMessage[]>([]);
  protected readonly calc = signal<CalcId>('medida');
  protected readonly values = signal<Values>({});
  protected readonly busy = signal(false);
  protected readonly saved = signal<{ id: string; text: string } | null>(null);
  protected readonly model = computed(() => this.store.preferences().ollama.model);

  protected readonly tips = computed(() => TIPS[this.craftId()]);
  protected readonly hint = computed(() => HINTS[this.craftId()]);
  protected readonly projects = computed<Option[]>(() => [
    { value: '', label: 'Nenhum projeto' },
    ...this.store
      .projects()
      .filter((p) => p.craftId === this.craftId())
      .map((p) => ({ value: p.id, label: p.name || 'Sem nome' })),
  ]);
  protected readonly calcs = computed(() =>
    CALCS_OF[this.craftId()].map((id) => ({ id, label: CALC_LABELS[id] })),
  );
  protected readonly result = computed(() =>
    solve(this.calc(), this.values(), this.service.context(this.values(), this.project())),
  );
  protected readonly inList = computed(() => {
    const buy = this.result().stock?.buy;
    return !!buy && this.inventory.inShoppingList(this.craftId(), buy);
  });

  protected readonly fields = computed<Field[]>(() => {
    const base: Field[] = CALC_FIELDS[this.calc()];
    if (this.calc() === 'fio') {
      const yarns = this.store
        .materials()
        .filter((m) => m.type === 'Linha' && m.use.includes(this.craftId()))
        .map((m) => ({ value: m.id, label: this.inventory.label(m) }));
      const known = yarns.some((y) => y.value === this.values()['yarn']);
      return [
        {
          key: 'yarn',
          label: 'Linha',
          wide: true,
          options: [...yarns, { value: '', label: 'Outra linha' }],
        },
        ...base,
        ...(known ? [] : [{ key: 'each', label: 'Metros por novelo' }]),
      ];
    }
    if (this.calc() === 'meadas') {
      const colors = !!this.project()?.colors.length;
      const every = colors && this.values()['scope'] === ALL_COLORS;
      return [
        ...(colors
          ? [{ key: 'scope', label: 'Calcular', wide: true, options: [ALL_COLORS, 'Uma cor'] }]
          : []),
        ...(every ? [] : [{ key: 'points', label: 'Pontos da cor' }]),
        ...base,
      ];
    }
    return base;
  });

  constructor() {
    effect(() => {
      const id = this.craftId();
      const project = this.projeto();
      untracked(() =>
        this.enter(id, this.store.project(project ?? '')?.craftId === id ? project! : ''),
      );
    });
    effect(() => {
      this.messages();
      this.busy();
      setTimeout(() => {
        const el = this.box()?.nativeElement;
        if (el) el.scrollTop = el.scrollHeight;
      });
    });
  }

  /** Com projeto, a conversa começa vazia; sem projeto, continua a última */
  private enter(craftId: string, projectId: string): void {
    const old = projectId ? undefined : this.store.conversations()[craftId];
    this.projectId.set(projectId);
    this.saved.set(null);
    this.messages.set(old?.messages ?? []);
    this.calc.set((old?.calc as CalcId | undefined) ?? CALCS_OF[craftId][0]);
    this.values.set({
      ...this.service.valuesFor(craftId, this.store.project(projectId)),
      ...old?.values,
    });
  }
  private keep(): void {
    if (this.projectId()) return;
    this.store.quiet({
      conversations: {
        ...this.store.conversations(),
        [this.craftId()]: {
          messages: this.messages().slice(-MAX_MESSAGES),
          calc: this.calc(),
          values: this.values(),
        },
      },
    });
  }

  protected pickCraft(id: string): void {
    if (this.craft()) void this.router.navigate(['/a', id, 'assistente']);
    else this.picked.set(id);
  }
  protected pickProject(id: string): void {
    this.projectId.set(id);
    this.values.set(this.service.valuesFor(this.craftId(), this.store.project(id)));
    this.saved.set(null);
  }
  protected clear(): void {
    this.messages.set([]);
    this.saved.set(null);
    this.keep();
  }

  // ---------------------------------------------------------------- conversa

  protected async ask(question: string, field?: HTMLInputElement): Promise<void> {
    const text = question.trim();
    if (!text || this.busy()) return;
    if (field) field.value = '';
    const history = this.messages();
    const craftId = this.craftId();
    this.messages.set([...history, { from: 'eu', text }]);
    this.busy.set(true);
    const reply = await this.service.ask(text, craftId, this.values(), history, this.project());
    this.busy.set(false);
    if (craftId !== this.craftId()) return;
    this.messages.update((m) => [...m, { from: 'assistente', ...reply }]);
    if (reply.calc) this.open(reply.calc, reply.values ?? {});
    this.keep();
  }
  protected cancel(): void {
    void window.atelie.ollamaCancel();
  }
  protected labelOf(calc: string): string {
    return (CALC_LABELS[calc as CalcId] ?? '').toLowerCase();
  }
  protected paragraphs(text: string): string[] {
    return text.split(/\n+/).filter(Boolean);
  }

  // ---------------------------------------------------------------- conta

  protected open(calc: string, values?: Values): void {
    this.calc.set(calc as CalcId);
    if (values) this.values.update((v) => ({ ...v, ...values }));
    this.saved.set(null);
  }
  protected set(key: string, value: string): void {
    this.values.update((v) => ({ ...v, [key]: value }));
    this.saved.set(null);
    this.keep();
  }
  protected shop(): void {
    const buy = this.result().stock?.buy;
    if (!buy) return;
    this.inventory.shop(this.craftId(), [buy]);
    this.toast.show(`${buy} foi para a lista de compras.`);
  }

  /** Guarda a conta nas anotações do projeto, ou cria um projeto com ela */
  protected save(): void {
    const r = this.result();
    if (r.invalid) return;
    const lines = this.calc() === 'tecido' ? [] : r.lines.map(([a, b]) => `- ${a} = ${b}`);
    const note = [`${CALC_LABELS[this.calc()]}: ${r.say}`, ...lines].join('\n');
    const project = this.project();
    if (project) {
      this.store.updateProject(project.id, {
        notes: [project.notes, note].filter(Boolean).join('\n\n'),
      });
      this.saved.set({ id: project.id, text: 'Conta guardada nas anotações.' });
      return;
    }
    const craft = this.store.craft(this.craftId())!;
    const v = this.values();
    const yarn =
      this.calc() === 'fio' ? this.store.materials().find((m) => m.id === v['yarn']) : undefined;
    const created = newProject(craft.id, {
      name: `Ideia de ${craft.name.toLowerCase()}`,
      notes: note,
      details: isCross(craft.id)
        ? { wide: v['wide'], high: v['high'], count: v['count'] }
        : v['sts']
          ? { gauge: `${v['sts']} pontos × ${v['rws']} carreiras` }
          : {},
      mats: yarn
        ? [
            {
              name: this.inventory.label(yarn),
              materialId: yarn.id,
              need: toNumber(r.big[0][0]),
              price: 0,
            },
          ]
        : [],
    });
    this.store.change({ projects: [...this.store.projects(), created] });
    this.projectId.set(created.id);
    this.saved.set({
      id: created.id,
      text: `Projeto “${created.name}” criado, com a conta nas anotações.`,
    });
  }
}
