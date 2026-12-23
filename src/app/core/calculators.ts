import type { Material } from '../../../shared/models';
import { COUNTS, effectiveCount } from './catalog';
import { br, count, toNumber } from './text';

/** As contas do assistente. A LLM escolhe a conta e preenche os campos; quem calcula é este arquivo */
export type CalcId =
  'medida' | 'amostra' | 'ritmo' | 'fio' | 'voltas' | 'bola' | 'correntes' | 'tecido' | 'meadas';
export type Values = Record<string, string>;

export const CALC_LABELS: Record<CalcId, string> = {
  medida: 'Pontos por medida',
  amostra: 'Comparar amostra',
  ritmo: 'Aumentos e diminuições',
  fio: 'Quanto fio',
  voltas: 'Círculo',
  bola: 'Bola',
  correntes: 'Correntes',
  tecido: 'Tamanho e tecido',
  meadas: 'Meadas',
};

export const CALCS_OF: Record<string, CalcId[]> = {
  trico: ['medida', 'amostra', 'ritmo', 'fio'],
  croche: ['voltas', 'bola', 'correntes', 'amostra', 'fio'],
  'ponto-cruz': ['tecido', 'meadas'],
};

export const START_VALUES: Record<string, Values> = {
  trico: {
    head: '56',
    ease: '-10',
    sts: '22',
    rws: '30',
    height: '22',
    mult: '4',
    rg: '22',
    mg: '20',
    rs: '112',
    way: 'Diminuir',
    n: '112',
    k: '8',
    yarn: '',
    meters: '190',
    each: '100',
    extra: '10',
  },
  croche: {
    stitch: 'Ponto baixo',
    diam: '10',
    ball: '8',
    width: '35',
    plus: '0',
    sts: '16',
    rws: '18',
    mult: '1',
    rg: '16',
    mg: '14',
    rs: '80',
    yarn: '',
    meters: '380',
    each: '100',
    extra: '10',
  },
  'ponto-cruz': {
    wide: '100',
    high: '140',
    count: '14 ct',
    edge: '7',
    points: '2000',
    strands: '2',
    extra: '30',
    each: '8',
    scope: 'Uma cor',
  },
};

export const STITCHES = ['Ponto baixo', 'Meio ponto alto', 'Ponto alto'];
export const ALL_COLORS = 'Todas as cores do projeto';

export interface CalcField {
  key: string;
  label: string;
  options?: string[];
  wide?: boolean;
}

/** Campos fixos de cada conta (a linha do inventário e as cores do projeto entram na tela) */
export const CALC_FIELDS: Record<CalcId, CalcField[]> = {
  medida: [
    { key: 'head', label: 'Medida (cm)' },
    { key: 'ease', label: 'Folga (%)' },
    { key: 'sts', label: 'Pontos em 10 cm' },
    { key: 'rws', label: 'Carreiras em 10 cm' },
    { key: 'height', label: 'Altura (cm)' },
    { key: 'mult', label: 'Múltiplo do ponto' },
  ],
  amostra: [
    { key: 'rg', label: 'Pontos em 10 cm na receita' },
    { key: 'mg', label: 'Pontos em 10 cm na minha' },
    { key: 'rs', label: 'Pontos que a receita monta' },
    { key: 'mult', label: 'Múltiplo do ponto' },
  ],
  ritmo: [
    { key: 'way', label: 'O que fazer', options: ['Diminuir', 'Aumentar'], wide: true },
    { key: 'n', label: 'Pontos na agulha' },
    { key: 'k', label: 'Pontos a mudar' },
  ],
  fio: [
    { key: 'meters', label: 'Metros da receita' },
    { key: 'extra', label: 'Sobra (%)' },
  ],
  voltas: [
    { key: 'stitch', label: 'Ponto', options: STITCHES, wide: true },
    { key: 'diam', label: 'Diâmetro (cm)' },
    { key: 'rws', label: 'Carreiras em 10 cm' },
  ],
  bola: [
    { key: 'ball', label: 'Diâmetro (cm)', wide: true },
    { key: 'sts', label: 'Pontos em 10 cm' },
    { key: 'rws', label: 'Carreiras em 10 cm' },
  ],
  correntes: [
    { key: 'stitch', label: 'Ponto', options: STITCHES, wide: true },
    { key: 'width', label: 'Largura (cm)' },
    { key: 'sts', label: 'Pontos em 10 cm' },
    { key: 'mult', label: 'Múltiplo do ponto' },
    { key: 'plus', label: 'Pontos extras' },
  ],
  tecido: [
    { key: 'wide', label: 'Largura em pontos' },
    { key: 'high', label: 'Altura em pontos' },
    { key: 'count', label: 'Contagem', options: COUNTS },
    { key: 'edge', label: 'Borda de cada lado (cm)' },
  ],
  meadas: [
    { key: 'count', label: 'Contagem', options: COUNTS },
    { key: 'strands', label: 'Fios na agulha' },
    { key: 'extra', label: 'Sobra (%)' },
    { key: 'each', label: 'Metros por meada' },
  ],
};

export interface CalcResult {
  /** Até dois números grandes: [valor, legenda] */
  big: [string, string][];
  explain: string;
  /** Resposta em uma frase, usada na conversa e nas anotações */
  say: string;
  lines: [string, string][];
  linesTitle: string;
  /** Falta preencher alguma coisa */
  invalid: boolean;
  stock?: { text: string; ok: boolean; buy: string };
}

/** O que a conta pode consultar no inventário e no projeto */
export interface CalcContext {
  yarn?: Material;
  yarnLabel: string;
  yarnUnit: (n: number) => string;
  yarnFree: number;
  colors: { name: string; points: number; free: number | null }[];
  cloth: (count: string) => string | null;
}

/** Tipo de ponto → nome no plural, pontos no anel mágico, correntes a mais, corrente em que entra */
const STITCH_INFO: Record<string, { name: string; ring: number; extra: number; enter: number }> = {
  'Ponto baixo': { name: 'pontos baixos', ring: 6, extra: 1, enter: 2 },
  'Meio ponto alto': { name: 'meios pontos altos', ring: 8, extra: 1, enter: 3 },
  'Ponto alto': { name: 'pontos altos', ring: 12, extra: 2, enter: 4 },
};

const pts = (n: number) => count(n, 'ponto', 'pontos');
const rounds = (n: number) => count(n, 'volta', 'voltas');
const skeins = (n: number) => count(n, 'meada', 'meadas');
const signed = (v: string) => parseFloat(String(v).replace(',', '.')) || 0;

function invalid(text: string): CalcResult {
  return {
    big: [['–', 'falta um número']],
    explain: text,
    say: text,
    lines: [],
    linesTitle: '',
    invalid: true,
  };
}
function result(
  r: Omit<CalcResult, 'invalid' | 'lines' | 'linesTitle'> & Partial<CalcResult>,
): CalcResult {
  return { invalid: false, lines: [], linesTitle: '', ...r };
}
/** Volta de aumento em círculo: "(2 pontos, 1 aumento) × 6" */
function growRound(i: number, ring: number): string {
  if (i === 1) return `${ring} pontos no anel mágico`;
  if (i === 2) return `${ring} aumentos`;
  return `(${pts(i - 2)}, 1 aumento) × ${ring}`;
}

export function solve(calc: CalcId, v: Values, ctx: CalcContext): CalcResult {
  const n = (key: string) => toNumber(v[key]);
  const mult = Math.max(1, Math.round(n('mult')));
  const near = (x: number) => Math.max(mult, Math.round(x / mult) * mult);
  const stitch = STITCH_INFO[v['stitch']] ?? STITCH_INFO['Ponto baixo'];

  switch (calc) {
    case 'medida': {
      if (!n('head') || !n('sts')) return invalid('Preencha a medida e os pontos da amostra.');
      const ease = signed(v['ease']);
      const width = n('head') * (1 + ease / 100);
      if (width <= 0) return invalid('A folga precisa ser maior que -100%.');
      const raw = (width * n('sts')) / 10;
      const cast = near(raw);
      const rows = Math.round((n('height') * n('rws')) / 10);
      return result({
        big: [
          [br(cast, 0), 'pontos para montar'],
          [br(rows, 0), 'carreiras no total'],
        ],
        explain:
          (ease < 0
            ? 'Com folga negativa, a peça fica menor que a medida e estica no corpo. '
            : '') +
          `${br(width)} cm de peça × ${br(n('sts') / 10, 2)} pontos por cm = ${br(raw)}. ` +
          (mult > 1
            ? `Arredondei para um múltiplo de ${mult}, para o ponto fechar certinho.`
            : 'Arredondei para o ponto inteiro mais próximo.'),
        say: `Monte ${pts(cast)}${rows ? ` e faça ${count(rows, 'carreira', 'carreiras')}` : ''}.`,
      });
    }

    case 'amostra': {
      if (!n('rg') || !n('mg') || !n('rs'))
        return invalid('Preencha as duas amostras e os pontos da receita.');
      const wanted = (n('rs') / n('rg')) * 10;
      const mine = (n('rs') / n('mg')) * 10;
      const fixed = near((n('rs') * n('mg')) / n('rg'));
      return result({
        big: [
          [`${br(mine)} cm`, 'com a minha amostra'],
          [br(fixed, 0), `pontos para dar ${br(wanted)} cm`],
        ],
        explain:
          n('mg') === n('rg')
            ? 'As amostras são iguais. Pode seguir a receita como está.'
            : mine > wanted
              ? 'Sua amostra está mais frouxa que a da receita, então a peça fica maior. Tente uma agulha menor ou mude a quantidade de pontos.'
              : 'Sua amostra está mais apertada que a da receita, então a peça fica menor. Tente uma agulha maior ou mude a quantidade de pontos.',
        say: `Com ${pts(n('rs'))} a peça fica com ${br(mine)} cm. Para chegar em ${br(wanted)} cm, monte ${pts(fixed)}.`,
      });
    }

    case 'ritmo': {
      const total = Math.round(n('n'));
      const changes = Math.round(n('k'));
      const down = v['way'] !== 'Aumentar';
      if (!total || !changes) return invalid('Preencha os pontos na agulha e quantos vão mudar.');
      const most = Math.floor(down ? total / 2 : total);
      if (changes > most) return invalid(`Não cabe em uma carreira só. O máximo aqui é ${most}.`);
      const size = Math.floor(total / changes);
      const rest = total % changes;
      const times = (k: number) => `repetir ${count(k, 'vez', 'vezes')}`;
      const group = (s: number) =>
        down ? (s > 2 ? `${pts(s - 2)}, ` : '') + '2 pontos juntos' : `${pts(s)}, 1 aumento`;
      const lines: [string, string][] = [[group(size), times(changes - rest)]];
      if (rest) lines.push([group(size + 1), times(rest)]);
      const end = down ? total - changes : total + changes;
      return result({
        big: [
          [br(end, 0), 'pontos no fim da carreira'],
          [br(changes, 0), down ? 'diminuições' : 'aumentos'],
        ],
        explain: rest
          ? 'A divisão não é exata, então são dois intervalos. Alterne os dois para espalhar bem.'
          : 'A divisão é exata: o mesmo intervalo na carreira toda.',
        lines,
        linesTitle: 'Carreira',
        say: `Você termina com ${pts(end)}. Repita: ${lines.map(([a, b]) => `${a} (${b.replace('repetir ', '')})`).join('; ')}.`,
      });
    }

    case 'fio': {
      const each = ctx.yarn ? ctx.yarn.meters : n('each');
      if (ctx.yarn && !each)
        return invalid('Essa linha está sem os metros por unidade. Complete em Materiais.');
      if (!n('meters') || !each)
        return invalid('Preencha os metros da receita e os metros por novelo.');
      const total = n('meters') * (1 + n('extra') / 100);
      const need = Math.ceil(total / each - 1e-9);
      const gap = Math.max(0, need - ctx.yarnFree);
      const free = `Tenho ${count(ctx.yarnFree, 'livre', 'livres')}`;
      return result({
        big: [
          [br(need, 0), ctx.yarnUnit(need)],
          [`${br(total, 0)} m`, 'com a sobra'],
        ],
        explain: `${br(n('meters'), 0)} m + ${br(n('extra'))}% de sobra = ${br(total, 0)} m. Cada ${ctx.yarnUnit(1)} tem ${br(each, 0)} m, então arredondei para cima.`,
        say: `Você precisa de ${need} ${ctx.yarnUnit(need)}${ctx.yarn ? ` de ${ctx.yarnLabel}` : ''}.`,
        stock: ctx.yarn && {
          ok: !gap,
          buy: gap ? ctx.yarnLabel : '',
          text: gap
            ? `${free}, ${gap === 1 ? 'falta 1' : `faltam ${br(gap)}`}`
            : `${free}, dá para fazer`,
        },
      });
    }

    case 'voltas': {
      if (!n('diam') || !n('rws')) return invalid('Preencha o diâmetro e as carreiras da amostra.');
      const total = Math.min(200, Math.max(1, Math.round(((n('diam') / 2) * n('rws')) / 10)));
      return result({
        big: [
          [br(total, 0), total === 1 ? 'volta' : 'voltas'],
          [br(total * stitch.ring, 0), 'pontos na última'],
        ],
        explain: `Começa com ${stitch.ring} ${stitch.name} e aumenta ${stitch.ring} por volta, para o círculo ficar plano. Se ondular, faça uma volta sem aumento.`,
        lines: Array.from({ length: total }, (_, i) => [
          `Volta ${i + 1}: ${growRound(i + 1, stitch.ring)}`,
          pts((i + 1) * stitch.ring),
        ]),
        linesTitle: 'Volta a volta',
        say: `${total === 1 ? 'É' : 'São'} ${rounds(total)} em ${(v['stitch'] || 'ponto baixo').toLowerCase()}, e a última tem ${pts(total * stitch.ring)}.`,
      });
    }

    case 'bola': {
      if (!n('ball') || !n('sts') || !n('rws')) return invalid('Preencha o diâmetro e a amostra.');
      const grow = Math.min(100, Math.max(2, Math.round((Math.PI * n('ball') * n('sts')) / 60)));
      const flat = Math.max(
        1,
        Math.round((((Math.PI * n('ball')) / 2) * n('rws')) / 10) - (2 * grow - 1),
      );
      const total = 2 * grow - 1 + flat;
      const lines: [string, string][] = [];
      for (let i = 1; i <= grow; i++) lines.push([`Volta ${i}: ${growRound(i, 6)}`, pts(i * 6)]);
      lines.push([
        `${flat === 1 ? `Volta ${grow + 1}` : `Voltas ${grow + 1} a ${grow + flat}`}: sem aumento`,
        pts(grow * 6),
      ]);
      for (let i = grow; i > 1; i--) {
        lines.push([
          `Volta ${grow + flat + grow - i + 1}: ${i === 2 ? '6 diminuições' : `(${pts(i - 2)}, 1 diminuição) × 6`}`,
          pts((i - 1) * 6),
        ]);
      }
      return result({
        big: [
          [br(total, 0), 'voltas'],
          [br(grow * 6, 0), 'pontos na parte mais larga'],
        ],
        explain:
          'Em ponto baixo, começando com 6 no anel mágico. Coloque o enchimento antes das últimas voltas e feche os 6 pontos com a agulha de tapeçaria.',
        lines,
        linesTitle: 'Volta a volta',
        say: `São ${rounds(total)} em ponto baixo: aumente até ${pts(grow * 6)}, faça ${rounds(flat)} sem aumento e diminua até 6.`,
      });
    }

    case 'correntes': {
      if (!n('width') || !n('sts')) return invalid('Preencha a largura e os pontos da amostra.');
      const plus = Math.round(n('plus'));
      const stitches = near((n('width') * n('sts')) / 10 - plus) + plus;
      const chains = stitches + stitch.extra;
      return result({
        big: [
          [br(chains, 0), 'correntes para começar'],
          [br(stitches, 0), 'pontos por carreira'],
        ],
        explain:
          stitch.enter === 2
            ? 'Tem 1 corrente a mais para virar. Entre na 2ª corrente a partir da agulha.'
            : `As ${stitch.enter - 1} correntes da virada contam como o primeiro ponto. Entre na ${stitch.enter}ª corrente a partir da agulha.`,
        say: `Faça ${chains} correntes. Dão ${stitches} ${stitch.name} por carreira, com ${br((stitches / n('sts')) * 10)} cm.`,
      });
    }

    case 'tecido': {
      if (!n('wide') || !n('high')) return invalid('Preencha a largura e a altura do gráfico.');
      const at = (c: string) => [n('wide'), n('high')].map((x) => (x / effectiveCount(c)) * 2.54);
      const [w, h] = at(v['count']);
      const cut = (x: number) => Math.ceil(x + 2 * n('edge') - 1e-9);
      const short = v['count'].split(',')[0];
      const mine = ctx.cloth(short);
      return result({
        big: [
          [`${br(w)} × ${br(h)}`, 'cm de bordado'],
          [`${cut(w)} × ${cut(h)}`, 'cm de tecido para cortar'],
        ],
        explain: `Cada 2,54 cm tem ${effectiveCount(v['count'])} pontos. Somei ${br(n('edge'))} cm de borda de cada lado, para o bastidor e o acabamento.`,
        lines: COUNTS.map((c) => [
          c,
          at(c)
            .map((x) => br(x))
            .join(' × ') + ' cm',
        ]),
        linesTitle: 'O mesmo gráfico em outros tecidos',
        say: `No tecido de ${v['count']}, o bordado fica com ${br(w)} × ${br(h)} cm. Corte ${cut(w)} × ${cut(h)} cm.`,
        stock: {
          ok: !!mine,
          text: mine ? `Tenho ${mine}` : `Não tenho tecido de ${short} na minha lista`,
          buy: mine ? '' : `Tecido de ${short}`,
        },
      });
    }

    case 'meadas': {
      const every = v['scope'] === ALL_COLORS && ctx.colors.length > 0;
      if ((!every && !n('points')) || !n('strands') || !n('each'))
        return invalid('Preencha os pontos, os fios na agulha e os metros da meada.');
      // Cada ponto gasta duas diagonais na frente e, em média, dois lados atrás
      const meters = (points: number) =>
        (((points * (2 * Math.SQRT2 + 2) * 2.54) / effectiveCount(v['count']) / 100) *
          n('strands') *
          (1 + n('extra') / 100)) /
        6;
      const need = (points: number) => Math.max(1, Math.ceil(meters(points) / n('each') - 1e-9));
      const points = every ? ctx.colors.reduce((a, c) => a + c.points, 0) : n('points');
      const total = every ? ctx.colors.reduce((a, c) => a + need(c.points), 0) : need(points);
      return result({
        big: [
          [br(total, 0), total === 1 ? 'meada' : 'meadas'],
          [`${br(meters(points))} m`, 'de meada, com a sobra'],
        ],
        explain:
          'Conta para meada de 6 fios. É uma estimativa: trocar muito de lugar no gráfico gasta mais linha, e a sobra cobre isso.',
        lines: every
          ? ctx.colors.map((c) => {
              const k = need(c.points);
              const have = !c.free ? 'falta' : c.free >= k ? 'tenho' : `tenho ${br(c.free)}`;
              return [`${c.name}, ${pts(c.points)}`, `${skeins(k)}, ${have}`];
            })
          : [],
        linesTitle: 'Cores deste projeto',
        say: every
          ? `Para as ${ctx.colors.length} cores do projeto em ${v['count']}, separe ${skeins(total)}.`
          : `Para ${pts(points)} em ${v['count']}, separe ${skeins(total)} dessa cor.`,
      });
    }
  }
}
