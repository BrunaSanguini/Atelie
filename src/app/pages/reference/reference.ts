import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { BASE_CRAFTS, isCross } from '../../core/catalog';
import { Inventory } from '../../core/inventory';
import {
  CLOTH_GUIDE,
  CREDIT,
  CROCHET_TERMS,
  CROSS_TERMS,
  KNIT_TERMS,
  YARN_GUIDES,
  YARN_WEIGHTS,
} from '../../core/reference';
import { Store } from '../../core/store';
import { br, fold } from '../../core/text';
import { Shell } from '../../ui/shell';
import { Tabs } from '../../ui/tabs';

type GuideId = 'Agulhas' | 'Weights' | 'Abreviações' | 'Tecidos' | 'Termos';

interface Guide {
  id: GuideId;
  intro: string;
  columns: { label: string; width: string; own?: boolean }[];
  rows: string[][];
  credit: boolean;
}

@Component({
  selector: 'app-reference',
  imports: [Shell, Tabs],
  templateUrl: './reference.html',
  styles: `
    .table {
      max-width: 1080px;
      min-width: 620px;
      font-size: 16px;
    }
    .table td,
    .table th {
      height: 50px;
    }
    .field {
      flex: 1 1 280px;
      width: auto;
      max-width: 620px;
    }
    .intro {
      max-width: 780px;
      line-height: 1.5;
      color: var(--soft);
    }
  `,
})
export class Reference {
  private readonly store = inject(Store);
  private readonly inventory = inject(Inventory);
  private readonly router = inject(Router);
  readonly craft = input.required<string>();
  /** Termo vindo da busca geral */
  readonly busca = input<string>();
  readonly v = input<string>();

  protected readonly crafts = BASE_CRAFTS.map((c) => ({ id: c.id, label: c.name }));
  protected readonly query = signal('');
  private readonly picked = signal<GuideId | null>(null);
  protected readonly credit = CREDIT;

  protected readonly guides = computed(() => this.guidesOf(this.craft()));
  protected readonly found = computed(() =>
    this.guides().map((g) => ({ ...g, rows: filterRows(g, this.query()) })),
  );
  protected readonly guide = computed(
    () => this.found().find((g) => g.id === this.picked()) ?? this.found()[0],
  );
  protected readonly tabs = computed(() =>
    this.found().map((g) => ({
      id: g.id,
      label: this.query().trim() ? `${g.id} ${g.rows.length}` : g.id,
    })),
  );
  protected readonly placeholder = computed(() =>
    isCross(this.craft())
      ? 'Ex.: 14 ct, backstitch'
      : this.craft() === 'trico'
        ? 'Ex.: 4 mm, US 7, k2tog'
        : 'Ex.: 3,5 mm, US H-8, dc',
  );
  protected readonly emptyText = computed(() => {
    if (this.guide().rows.length) return '';
    const other = this.found().find((g) => g.rows.length);
    return other
      ? `Nada em ${this.guide().id}, mas há resultado em ${other.id}.`
      : 'Nada encontrado. Tente outra sigla ou medida.';
  });

  constructor() {
    // Busca geral: abre no primeiro artesanato que tiver o termo
    effect(() => {
      this.v();
      const query = this.busca();
      if (!query) return;
      for (const id of [this.craft(), ...BASE_CRAFTS.map((c) => c.id)]) {
        const guide = this.guidesOf(id).find((g) => filterRows(g, query).length);
        if (!guide) continue;
        if (id !== this.craft()) {
          void this.router.navigate(['/a', id, 'consulta'], {
            queryParams: { busca: query },
            replaceUrl: true,
          });
          return;
        }
        this.picked.set(guide.id);
        break;
      }
      this.query.set(query);
    });
  }

  protected pickCraft(id: string): void {
    this.query.set('');
    void this.router.navigate(['/a', id, 'consulta']);
  }
  protected pick(id: string): void {
    this.picked.set(id as GuideId);
  }

  private guidesOf(craftId: string): Guide[] {
    if (isCross(craftId)) {
      return [
        {
          id: 'Tecidos',
          credit: false,
          intro:
            'Quanto maior a contagem, menor o ponto. Fios e agulhas são os mais usados; teste no canto do tecido.',
          columns: [
            { label: 'Tecido', width: '29%' },
            { label: 'Pontos por cm', width: '15%' },
            { label: '100 pontos medem', width: '17%' },
            { label: 'Fios da meada', width: '22%' },
            { label: 'Agulha de tapeçaria', width: '17%' },
          ],
          rows: CLOTH_GUIDE.map(([name, ct, strands, needle]) => [
            name,
            br(ct / 2.54),
            `${br((100 / ct) * 2.54)} cm`,
            strands,
            `nº ${needle}`,
          ]),
        },
        {
          id: 'Termos',
          credit: false,
          intro: 'Os termos mais comuns em gráficos e kits em inglês.',
          columns: [
            { label: 'Em inglês', width: '24%' },
            { label: 'Em português', width: '26%' },
            { label: 'O que é', width: '50%' },
          ],
          rows: CROSS_TERMS,
        },
      ];
    }
    const knit = craftId === 'trico';
    const guide = YARN_GUIDES[knit ? 'trico' : 'croche'];
    return [
      {
        id: 'Agulhas',
        credit: true,
        intro:
          'Confie sempre nos milímetros: a numeração americana pode variar de uma marca para outra.',
        columns: [
          { label: 'Milímetros', width: '22%' },
          { label: 'Tamanho americano', width: '26%' },
          { label: 'Na minha lista', width: '52%', own: true },
        ],
        rows: guide.needles.map(([mm, us]) => [
          `${mm} mm`,
          us ? `US ${us}` : 'Sem equivalente',
          this.myNeedles(craftId, mm),
        ]),
      },
      {
        id: 'Weights',
        credit: true,
        intro: 'São pontos de partida. O que vale é a sua amostra bater com o gauge da receita.',
        columns: [
          { label: 'Weight', width: '17%' },
          { label: 'Também aparece como', width: '22%' },
          { label: 'Pontos em 10 cm', width: '17%' },
          { label: 'Agulha sugerida', width: '17%' },
          { label: 'Linhas que tenho', width: '27%', own: true },
        ],
        rows: YARN_WEIGHTS.map(([name, also], i) => [
          name,
          also,
          ...guide.weights[i],
          this.myYarns(craftId, name),
        ]),
      },
      knit
        ? {
            id: 'Abreviações',
            credit: false,
            intro:
              'As siglas mais comuns em receitas de tricô em inglês. Se a receita explicar uma sigla de outro jeito, siga a receita.',
            columns: [
              { label: 'Sigla', width: '12%' },
              { label: 'Em inglês', width: '24%' },
              { label: 'Em português', width: '26%' },
              { label: 'O que fazer', width: '38%' },
            ],
            rows: KNIT_TERMS,
          }
        : {
            id: 'Abreviações',
            credit: true,
            intro:
              'Atenção: dc é ponto alto em receita americana e ponto baixo em receita britânica. Confira a origem da receita antes de começar.',
            columns: [
              { label: 'Em português', width: '28%' },
              { label: 'Receita americana (US)', width: '36%' },
              { label: 'Receita britânica (UK)', width: '36%' },
            ],
            rows: CROCHET_TERMS.map(([pt, us, usName, uk, ukName]) => [
              pt,
              `${us}  ${usName}`.trim(),
              `${uk}  ${ukName}`.trim(),
            ]),
          },
    ];
  }

  private myNeedles(craftId: string, mm: string): string {
    return this.store
      .materials()
      .filter(
        (m) =>
          m.type === 'Agulha' &&
          m.have > 0 &&
          m.use.includes(craftId) &&
          m.color.match(/^([\d,.]+)\s*mm/)?.[1].replace('.', ',') === mm,
      )
      .map((m) => {
        const rest = m.color.replace(/^[\d,.]+\s*mm,?\s*/, '');
        return `${m.name}${rest ? ` de ${rest}` : ''} (${m.have})`;
      })
      .join('; ');
  }
  private myYarns(craftId: string, weights: string): string {
    const total = new Map<string, { m: Parameters<Inventory['unit']>[0]; n: number }>();
    for (const m of this.store.materials()) {
      if (
        m.type !== 'Linha' ||
        m.have <= 0 ||
        !m.use.includes(craftId) ||
        !weights.split(' e ').includes(m.weight)
      )
        continue;
      const key = `${m.name}|${m.format}`;
      total.set(key, { m, n: (total.get(key)?.n ?? 0) + m.have });
    }
    return [...total]
      .map(([key, { m, n }]) => `${key.split('|')[0]} (${br(n)} ${this.inventory.unit(m, n)})`)
      .join(', ');
  }
}

/** "4" e "4 mm" procuram a medida exata; "US 7" procura o tamanho americano */
function filterRows(guide: Guide, query: string): string[][] {
  const q = fold(query).replace(/\./g, ',').replace(/½/g, ' 1/2');
  if (!q) return guide.rows;
  const clean = (t: string) => fold(t).replace(/\./g, ',').replace(/½/g, ' 1/2');
  if (guide.id === 'Agulhas') {
    const us = q.match(/^us\s*(.+)$/)?.[1].trim();
    if (us)
      return guide.rows.filter((r) => {
        const x = clean(r[1]).replace(/^us /, '');
        return [x, ...x.split(/[-/]/)].includes(us);
      });
    const mm = q.match(/^([\d,]+)\s*(?:mm)?$/)?.[1];
    if (mm) return guide.rows.filter((r) => clean(r[0]) === `${mm} mm`);
  }
  const rows = guide.rows.filter((r) => clean(r.join(' ')).includes(q));
  const exact = (r: string[]) =>
    r.some((c) =>
      clean(c)
        .split(/,? {1,2}/)
        .includes(q),
    );
  return rows.sort((a, b) => Number(exact(b)) - Number(exact(a)));
}
