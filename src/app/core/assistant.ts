import { Injectable, inject } from '@angular/core';
import type { ChatMessage, CraftId, Project } from '../../../shared/models';
import { COUNTS, isCross } from './catalog';
import {
  ALL_COLORS,
  CALCS_OF,
  CALC_FIELDS,
  CALC_LABELS,
  CalcContext,
  CalcId,
  START_VALUES,
  STITCHES,
  Values,
  solve,
} from './calculators';
import { Inventory } from './inventory';
import { Store } from './store';
import { fold, toNumber } from './text';

export interface Reply {
  text: string;
  calc?: CalcId;
  values?: Values;
}

interface ModelAnswer {
  texto?: unknown;
  conta?: unknown;
  valores?: unknown;
}

/**
 * Responde às perguntas. O Ollama interpreta o texto, escolhe a conta e preenche os números; o app
 * calcula. Sem o Ollama, o app reconhece as perguntas mais comuns por palavras-chave.
 */
@Injectable({ providedIn: 'root' })
export class Assistant {
  private readonly store = inject(Store);
  private readonly inventory = inject(Inventory);

  // ---------------------------------------------------------------- dados da conta

  /** Valores iniciais, com o que a ficha do projeto já sabe */
  valuesFor(craftId: CraftId, project?: Project): Values {
    const values = { ...START_VALUES[craftId] };
    const mine = this.store
      .materials()
      .find((m) => m.type === 'Linha' && m.use.includes(craftId) && m.have > 0);
    if (!isCross(craftId)) values['yarn'] = mine?.id ?? '';
    if (!project) return values;
    const put = (key: string, value: unknown) => {
      if (value) values[key] = String(value).replace('.', ',');
    };
    const d = project.details;
    if (isCross(craftId)) {
      put('wide', toNumber(d['wide']));
      put('high', toNumber(d['high']));
      if (COUNTS.includes(d['count'])) values['count'] = d['count'];
      if (project.colors.length) values['scope'] = ALL_COLORS;
      return values;
    }
    const gauge = numbers(d['gauge']);
    put('sts', gauge[0]);
    put('rws', gauge[1]);
    put('rg', gauge[0]);
    put('meters', numbers(d['meters'])[0]);
    put(craftId === 'trico' ? 'head' : 'width', numbers(project.sizes[0]?.measure)[0]);
    // Amostra com poucas carreiras é de ponto alto
    if (craftId === 'croche' && gauge[1] && gauge[1] / gauge[0] < 0.7)
      values['stitch'] = 'Ponto alto';
    const yarn = project.mats.map((m) => this.inventory.find(m)).find((m) => m?.type === 'Linha');
    if (yarn) values['yarn'] = yarn.id;
    return values;
  }

  context(values: Values, project?: Project): CalcContext {
    const inv = this.inventory;
    const yarn = this.store.materials().find((m) => m.id === values['yarn']);
    return {
      yarn,
      yarnLabel: yarn ? inv.label(yarn) : '',
      yarnUnit: (n) => (yarn ? inv.unit(yarn, n) : n === 1 ? 'novelo' : 'novelos'),
      yarnFree: yarn ? inv.free(yarn, project?.id) : 0,
      colors: (project?.colors ?? []).map((c) => {
        const m = this.store
          .materials()
          .find((x) => x.type === 'Linha' && c.code && x.code === c.code);
        return {
          name: `${c.name} ${c.code}`.trim(),
          points: c.total,
          free: m ? inv.free(m, project?.id) : null,
        };
      }),
      cloth: (count) => {
        const m = this.store
          .materials()
          .find((x) => x.type === 'Tecido' && x.have > 0 && fold(x.color).includes(count));
        return m ? `${inv.amount(m, m.have)} de ${inv.label(m)}` : null;
      },
    };
  }

  // ---------------------------------------------------------------- perguntas

  async ask(
    question: string,
    craftId: CraftId,
    values: Values,
    history: ChatMessage[],
    project?: Project,
  ): Promise<Reply> {
    const { host, model } = this.store.preferences().ollama;
    const answer = await window.atelie.ollamaChat({
      host,
      model,
      format: this.schema(craftId),
      messages: [
        { role: 'system', content: this.instructions(craftId, values, project) },
        ...history
          .slice(-8)
          .map((m) => ({
            role: m.from === 'eu' ? ('user' as const) : ('assistant' as const),
            content: m.text,
          })),
        { role: 'user', content: question },
      ],
    });
    if (answer.ok) {
      const parsed = this.read(answer.content, craftId, values, project);
      if (parsed) return parsed;
    } else if (answer.error === 'cancelado') {
      return { text: 'Resposta cancelada.' };
    }
    const offline = this.offline(question, craftId, values, project);
    const why = answer.ok ? 'O modelo não respondeu no formato esperado.' : answer.error;
    return offline
      ? { ...offline, text: `${offline.text}\n\n${why} Respondi só com as contas do app.` }
      : { text: `${why} Você ainda pode usar as contas ao lado.` };
  }

  private schema(craftId: CraftId): object {
    const calcs = CALCS_OF[craftId];
    const keys = new Set(calcs.flatMap((c) => CALC_FIELDS[c].map((f) => f.key)));
    if (isCross(craftId)) keys.add('points');
    return {
      type: 'object',
      properties: {
        texto: { type: 'string' },
        conta: { type: 'string', enum: ['nenhuma', ...calcs] },
        valores: {
          type: 'object',
          properties: Object.fromEntries([...keys].map((k) => [k, { type: ['string', 'number'] }])),
        },
      },
      required: ['texto', 'conta', 'valores'],
    };
  }

  private instructions(craftId: CraftId, values: Values, project?: Project): string {
    const craft = this.store.craft(craftId)?.name ?? '';
    const inv = this.inventory;
    const calcs = CALCS_OF[craftId]
      .map(
        (c) =>
          `- ${c} (${CALC_LABELS[c]}): ` +
          CALC_FIELDS[c]
            .map(
              (f) =>
                `${f.key} = ${f.label}${f.options ? ` [${f.options.join(' | ')}]` : ''}, agora ${values[f.key] || 'vazio'}`,
            )
            .join('; '),
      )
      .join('\n');
    const stock = this.store
      .materials()
      .filter((m) => m.use.includes(craftId))
      .slice(0, 60)
      .map(
        (m) =>
          `- ${inv.label(m)}${m.type === 'Linha' ? ` (${m.weight}, ${Object.keys(m.fiber).join(' e ') || 'fibra não informada'})` : ''}: livre ${inv.amount(m, inv.free(m, project?.id))}`,
      )
      .join('\n');
    const queue = this.store
      .projects()
      .filter((p) => p.craftId === craftId && p.status === 'Quero fazer')
      .slice(0, 30)
      .map((p) => {
        const missing = inv.missing(p);
        return `- ${p.name}: ${missing === null ? 'materiais não definidos' : missing ? `faltam ${missing} materiais` : 'tem todos os materiais'}, receita: ${p.own}`;
      })
      .join('\n');
    return [
      `Você é a assistente do Ateliê, um app de artesanato, e entende muito de ${craft}. Responda sempre em português do Brasil, de forma curta e prática.`,
      'Responda em JSON com texto, conta e valores.',
      'Nunca faça contas nem escreva quantidades de pontos, voltas, novelos, meadas ou centímetros calculados: o app calcula e mostra o resultado logo depois do seu texto.',
      'Se a pergunta pede uma quantidade ou medida, escolha a conta e preencha em valores só os campos que a pessoa informou, usando as chaves abaixo. Se não pede conta, use conta "nenhuma" e valores {}.',
      'Em texto, dê a orientação que a conta não dá: que fio combina, cuidados, próximos passos. No máximo 4 frases. Se faltar um dado importante, peça.',
      `Contas:\n${calcs}${isCross(craftId) ? '\n  Em meadas, points = pontos de uma cor.' : ''}`,
      project
        ? `A conversa é sobre o projeto "${project.name}" (${project.kind}, padrão ${project.pattern || 'não informado'}). Ficha: ${JSON.stringify(project.details)}.${project.notes ? ` Anotações: ${project.notes.slice(0, 600)}` : ''}`
        : '',
      `Materiais que a pessoa tem:\n${stock || '- nenhum cadastrado'}`,
      `Projetos na fila:\n${queue || '- nenhum'}`,
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  private read(
    content: string,
    craftId: CraftId,
    current: Values,
    project?: Project,
  ): Reply | null {
    let raw: ModelAnswer;
    try {
      raw = JSON.parse(content) as ModelAnswer;
    } catch {
      return null;
    }
    const text = typeof raw.texto === 'string' ? raw.texto.trim() : '';
    const calc = CALCS_OF[craftId].find((c) => c === raw.conta);
    if (!calc) return text ? { text } : null;
    const values = { ...current };
    const given = (typeof raw.valores === 'object' && raw.valores ? raw.valores : {}) as Record<
      string,
      unknown
    >;
    for (const field of CALC_FIELDS[calc]) {
      const value = given[field.key];
      if (typeof value !== 'string' && typeof value !== 'number') continue;
      if (field.options) {
        const match = field.options.find(
          (o) => fold(o) === fold(value) || fold(o).startsWith(fold(value) + ' '),
        );
        if (match) values[field.key] = match;
      } else if (
        Number.isFinite(parseFloat(String(value).replace(',', '.'))) &&
        toNumber(String(value).replace('-', '')) > 0
      ) {
        values[field.key] =
          String(value)
            .match(/-?\d+(?:[.,]\d+)?/)?.[0]
            .replace('.', ',') ?? values[field.key];
      }
    }
    if (calc === 'meadas' && toNumber(given['points'])) {
      values['points'] = String(given['points']);
      values['scope'] = 'Uma cor';
    }
    const solved = solve(calc, values, this.context(values, project));
    return { text: [solved.say, text].filter(Boolean).join('\n\n'), calc, values };
  }

  // ---------------------------------------------------------------- sem o Ollama

  /** Perguntas comuns por palavras-chave. null = não reconheceu */
  private offline(
    question: string,
    craftId: CraftId,
    current: Values,
    project?: Project,
  ): Reply | null {
    const t = fold(question).replace(/(\d)\.(\d{3})\b/g, '$1$2');
    const v = { ...current };
    const all = numbers(t);
    const grab = (re: RegExp, key: string): boolean => {
      const m = t.match(re);
      if (m) v[key] = m[1].replace('.', ',');
      return !!m;
    };
    const open = (calc: CalcId): Reply => {
      const solved = solve(calc, v, this.context(v, project));
      return { text: solved.say + (solved.stock ? ` ${solved.stock.text}.` : ''), calc, values: v };
    };
    const cm = /(\d+(?:[.,]\d+)?)\s*cm/;
    const pts = /(\d+(?:[.,]\d+)?)\s*(?:pontos|pts)/;
    const rows = /(\d+(?:[.,]\d+)?)\s*carreiras/;

    if (/que (eu )?tenho|posso fazer|posso comecar/.test(t))
      return { text: this.possible(craftId) };

    if (isCross(craftId)) {
      const count = t.match(/(\d+)\s*ct/);
      if (count)
        v['count'] = COUNTS.find((c) => parseInt(c, 10) === Number(count[1])) ?? v['count'];
      if (/meada|quanta linha/.test(t)) {
        if (grab(pts, 'points')) v['scope'] = 'Uma cor';
        grab(/(\d+)\s*fios?/, 'strands');
        return open('meadas');
      }
      const size = t.match(/(\d+)\s*(?:x|por)\s*(\d+)/);
      if (size) [v['wide'], v['high']] = [size[1], size[2]];
      return size || count || /tecido|tamanho|etamine|contagem|grafico|cort/.test(t)
        ? open('tecido')
        : null;
    }

    if (craftId === 'trico' && /aument|diminu/.test(t)) {
      v['way'] = /aument/.test(t) ? 'Aumentar' : 'Diminuir';
      if (all.length > 1)
        [v['k'], v['n']] = [Math.min(all[0], all[1]), Math.max(all[0], all[1])].map(String);
      else if (all.length) v['k'] = String(all[0]);
      return open('ritmo');
    }
    if (/quant[oa]s? (de )?(fio|la|linha|novelo|cone|metro)|metros/.test(t)) {
      grab(/(\d+(?:[.,]\d+)?)\s*(?:m\b|metros)/, 'meters');
      return open('fio');
    }
    if (craftId === 'croche') {
      v['stitch'] =
        STITCHES.slice()
          .reverse()
          .find(
            (s) => t.includes(fold(s)) && !(s === 'Ponto alto' && t.includes('meio ponto alto')),
          ) ?? v['stitch'];
      grab(rows, 'rws');
      if (/bola|esfera|amigurumi/.test(t)) return (grab(cm, 'ball'), open('bola'));
      if (/circulo|redond|volta/.test(t)) return (grab(cm, 'diam'), open('voltas'));
      if (/corrente|largura|comecar|manta|cachecol/.test(t))
        return (grab(cm, 'width'), grab(pts, 'sts'), open('correntes'));
    }
    if (
      craftId === 'trico' &&
      (/touca|gola|cabeca|largura|medida|manga|montar|meia/.test(t) || cm.test(t))
    ) {
      grab(cm, 'head');
      grab(pts, 'sts');
      grab(rows, 'rws');
      return open('medida');
    }
    if (/amostra|gauge|tensao|froux|apertad/.test(t)) {
      const mine = grab(/minh[^\d]*(\d+(?:[.,]\d+)?)/, 'mg');
      const theirs = grab(/receita[^\d]*(\d+(?:[.,]\d+)?)/, 'rg');
      if (!mine && !theirs && all.length) v['mg'] = String(all.at(-1));
      return open('amostra');
    }
    return null;
  }

  private possible(craftId: CraftId): string {
    const queue = this.store
      .projects()
      .filter((p) => p.craftId === craftId && p.status === 'Quero fazer')
      .map((p) => ({
        name: p.name + (p.own === 'Tenho' ? '' : ' (falta a receita)'),
        missing: this.inventory.missing(p),
      }));
    const names = (n: number) =>
      queue
        .filter((x) => x.missing === n)
        .map((x) => x.name)
        .join(', ');
    return [
      names(0)
        ? `Com o que está livre você já pode fazer: ${names(0)}.`
        : 'Nenhum projeto da sua fila tem todos os materiais agora.',
      names(1) ? `Falta só 1 material para: ${names(1)}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }
}

function numbers(text: unknown): number[] {
  return (String(text ?? '').match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) =>
    parseFloat(x.replace(',', '.')),
  );
}
