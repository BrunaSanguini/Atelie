import { Injectable, inject } from '@angular/core';
import type { Project } from '../../../shared/models';
import { isBase } from './catalog';
import { Inventory } from './inventory';
import { Store } from './store';
import { count, fold } from './text';

export interface SearchRow {
  title: string;
  sub: string;
  color: string;
  link: string[];
  /** Vai na URL para a tela destacar o item */
  query?: Record<string, string>;
}
export interface SearchGroup {
  title: string;
  rows: SearchRow[];
}

/** [prefixo mostrado quando a busca acha por aqui, texto]. Prefixo vazio = não precisa explicar */
type Part = [string, string | undefined];
type Candidate = SearchRow & { parts: Part[] };

/** Busca geral: projetos, materiais, listas, quadros e Para organizar */
@Injectable({ providedIn: 'root' })
export class Search {
  private readonly store = inject(Store);
  private readonly inventory = inject(Inventory);

  doing(): SearchGroup[] {
    const rows = this.store
      .projects()
      .filter((p) => p.status === 'Fazendo')
      .map((p) => this.project(p));
    return rows.length ? [{ title: 'Fazendo agora', rows }] : [];
  }

  find(query: string): SearchGroup[] {
    const { store, inventory } = this;
    const craftOf = (id: string) => store.craft(id) ?? { id, name: '', color: '#8C8C8C' };

    const materials = store.materials().map<Candidate>((m) => ({
      title: inventory.label(m),
      sub: m.have > 0 ? inventory.amount(m, m.have) : 'Acabou',
      color: m.type === 'Linha' ? m.swatch : '#8C8C8C',
      link: ['/materiais'],
      query: { item: m.id },
      parts: [
        ['', m.type],
        ['', m.brand],
        ['lote ', m.lot],
        ['', m.type === 'Linha' ? `${m.weight} ${m.format}` : ''],
        ['fibra: ', Object.keys(m.fiber).join(', ').toLowerCase()],
      ],
    }));

    const lists = store.lists().flatMap<Candidate>((l) => {
      const craft = craftOf(l.craftId);
      const base = { color: craft.color, link: ['/a', craft.id, 'listas'] };
      return [
        {
          ...base,
          title: l.title || 'Lista sem nome',
          sub: `${craft.name}, lista com ${count(l.items.length, 'item', 'itens')}`,
          query: { item: l.id },
          parts: [['', craft.name]],
        },
        ...l.items.map<Candidate>((i) => ({
          ...base,
          title: i.text,
          sub: `${craft.name}, em ${l.title}${i.done ? ', feito' : ''}`,
          query: { item: i.id },
          parts: [],
        })),
      ];
    });

    const boards = Object.entries(store.boards()).flatMap<Candidate>(([id, board]) => {
      const craft = craftOf(id);
      const base = { color: craft.color, link: ['/a', id, 'quadro'] };
      return [
        ...board.items
          .filter((i) => i.text || i.url || i.title || i.type === 'cor' || i.labels?.length)
          .map<Candidate>((i) => ({
            ...base,
            title:
              i.type === 'documento'
                ? i.title || 'Novo documento'
                : i.text || i.url || (i.type === 'cor' && i.color) || `Sem título (${i.type})`,
            sub: `${craft.name}, ${i.type} no quadro`,
            query: { item: i.id },
            parts: [
              ['', i.text ? i.url : ''],
              ['texto: ', i.type === 'documento' ? lineWith(i.text, query) : ''],
              ['cor ', i.type === 'cor' ? i.color : ''],
              ...(board.labels ?? [])
                .filter((l) => i.labels?.includes(l.id))
                .map<Part>((l) => ['etiqueta ', l.name]),
            ],
          })),
        ...board.comments
          .filter((c) => c.text)
          .map<Candidate>((c) => ({
            ...base,
            title: c.text,
            sub: `${craft.name}, comentário no quadro`,
            query: { item: c.id },
            parts: [],
          })),
      ];
    });

    const inbox = store
      .inbox()
      .filter((i) => i.text || i.url)
      .map<Candidate>((i) => ({
        title: i.text || i.url,
        sub: craftOf(i.craftId).name,
        color: craftOf(i.craftId).color,
        link: ['/organizar'],
        query: { item: i.id },
        parts: [['', i.text ? i.url : '']],
      }));

    return [
      {
        title: 'Projetos',
        rows: this.match(
          query,
          store.projects().map((p) => this.project(p, query)),
        ),
      },
      { title: 'Materiais', rows: this.match(query, materials) },
      { title: 'Listas', rows: this.match(query, lists) },
      { title: 'Quadros', rows: this.match(query, boards) },
      { title: 'Para organizar', rows: this.match(query, inbox) },
    ].filter((g) => g.rows.length);
  }

  /** Última opção da busca: levar o termo para a Consulta */
  reference(query: string, craftId: string | undefined): SearchRow {
    return {
      title: `Procurar “${query.trim()}” na Consulta`,
      sub: 'Agulhas, abreviações, tecidos e termos',
      color: '#8C8C8C',
      link: ['/a', craftId && isBase(craftId) ? craftId : 'trico', 'consulta'],
      query: { busca: query.trim() },
    };
  }

  private project(p: Project, query = ''): Candidate {
    const craft = this.store.craft(p.craftId);
    return {
      title: p.name || 'Sem nome',
      sub: `${craft?.name ?? ''}, ${p.status.toLowerCase()}`,
      color: craft?.color ?? '#8C8C8C',
      link: ['/receita', p.id],
      parts: [
        ['receita: ', p.recipe],
        ['por ', p.designer],
        ['', p.kind],
        ['', p.cat],
        ['', p.status],
        ['', craft?.name],
        ['padrão: ', p.pattern],
        ...p.mats.map<Part>((m) => {
          const found = this.inventory.find(m);
          return ['usa ', found ? this.inventory.label(found) : m.name];
        }),
        ...Object.values(p.details).map<Part>((x) => ['ficha: ', x]),
        ...p.colors.map<Part>((c) => ['cor: ', `${c.name} ${c.code}`]),
        ...p.steps.map<Part>((s) => ['passo: ', `${s.title} ${s.text}`]),
        ...p.files.map<Part>((f) => ['arquivo: ', f.name]),
        ['anotação: ', lineWith(p.notes, query)],
      ],
    };
  }

  /** Todas as palavras precisam aparecer. Quem acha pelo título vem antes */
  private match(query: string, candidates: Candidate[]): SearchRow[] {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const whole = words.join(' ');
    const found: { row: SearchRow; score: number }[] = [];
    for (const { parts, ...row } of candidates) {
      const title = fold(row.title);
      const text = title + ' ' + parts.map(([, x]) => fold(x)).join(' ');
      if (!words.every((w) => text.includes(w))) continue;
      const inTitle = words.every((w) => title.includes(w));
      const hit = inTitle
        ? undefined
        : parts.find(([, x]) => words.some((w) => !title.includes(w) && fold(x).includes(w)));
      const score = title.startsWith(whole) ? 0 : title.includes(whole) ? 1 : inTitle ? 2 : 3;
      found.push({
        score,
        row: hit?.[0] ? { ...row, sub: `${row.sub}, ${hit[0]}${hit[1]}` } : row,
      });
    }
    return found.sort((a, b) => a.score - b.score).map((x) => x.row);
  }
}

/** Linha do texto que tem alguma das palavras buscadas */
function lineWith(text: string, query: string): string | undefined {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return text.split('\n').find((line) => words.some((w) => fold(line).includes(w)));
}
