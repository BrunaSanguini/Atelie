/**
 * Tabelas da Consulta. Medidas de agulha e de linha: Craft Yarn Council (www.YarnStandards.com),
 * que pede o crédito mostrado na tela.
 */
export const CREDIT = "Fonte: Craft Yarn Council's www.YarnStandards.com";

interface YarnGuide {
  /** [milímetros, tamanho americano] */
  needles: [string, string][];
  /** [pontos em 10 cm, agulha sugerida], na ordem de YARN_WEIGHTS */
  weights: [string, string][];
}

export const YARN_GUIDES: Record<'trico' | 'croche', YarnGuide> = {
  trico: {
    needles: [
      ['1,5', '000'],
      ['1,75', '00'],
      ['2', '0'],
      ['2,25', '1'],
      ['2,75', '2'],
      ['3', ''],
      ['3,25', '3'],
      ['3,5', '4'],
      ['3,75', '5'],
      ['4', '6'],
      ['4,5', '7'],
      ['5', '8'],
      ['5,5', '9'],
      ['6', '10'],
      ['6,5', '10½'],
      ['7', ''],
      ['8', '11'],
      ['9', '13'],
      ['10', '15'],
      ['12,75', '17'],
      ['15', '19'],
      ['19', '35'],
      ['25', '50'],
    ],
    weights: [
      ['33 a 40', '1,5 a 2,25 mm'],
      ['27 a 32', '2,25 a 3,25 mm'],
      ['23 a 26', '3,25 a 3,75 mm'],
      ['21 a 24', '3,75 a 4,5 mm'],
      ['16 a 20', '4,5 a 5,5 mm'],
      ['12 a 15', '5,5 a 8 mm'],
      ['7 a 11', '8 a 12,75 mm'],
      ['6 ou menos', '12,75 mm ou mais'],
    ],
  },
  croche: {
    needles: [
      ['2,25', 'B-1'],
      ['2,5', ''],
      ['2,75', 'C-2'],
      ['3,25', 'D-3'],
      ['3,5', 'E-4'],
      ['3,75', 'F-5'],
      ['4', 'G-6'],
      ['4,5', '7'],
      ['5', 'H-8'],
      ['5,5', 'I-9'],
      ['6', 'J-10'],
      ['6,5', 'K-10½'],
      ['7', ''],
      ['8', 'L-11'],
      ['9', 'M/N-13'],
      ['10', 'N/P-15'],
      ['12', ''],
      ['15', 'P/Q'],
      ['16', 'Q'],
      ['19', 'S'],
    ],
    weights: [
      ['Siga a receita', 'Siga a receita'],
      ['21 a 32', '2,25 a 3,5 mm'],
      ['16 a 20', '3,5 a 4,5 mm'],
      ['12 a 17', '4,5 a 5,5 mm'],
      ['11 a 14', '5,5 a 6,5 mm'],
      ['8 a 11', '6,5 a 9 mm'],
      ['7 a 9', '9 a 15 mm'],
      ['6 ou menos', '15 mm ou mais'],
    ],
  },
};

/** [nome, também aparece como] */
export const YARN_WEIGHTS: [string, string][] = [
  ['Lace', '2 ply'],
  ['Fingering', 'Sock, baby, 3 a 4 ply'],
  ['Sport', 'Baby, 5 ply'],
  ['DK', 'Light worsted, 8 ply'],
  ['Worsted e Aran', 'Medium, 10 ply'],
  ['Bulky', 'Chunky, 12 ply'],
  ['Super bulky', '14 ply'],
  ['Jumbo', 'Roving, 16 ply'],
];

/** [sigla, em inglês, em português, o que fazer] */
export const KNIT_TERMS: [string, string, string, string][] = [
  ['CO', 'cast on', 'montar pontos', 'Colocar os primeiros pontos na agulha.'],
  ['BO', 'bind off (US), cast off (UK)', 'arrematar', 'Fechar os pontos no fim da peça.'],
  ['k', 'knit', 'ponto meia', 'Tecer o ponto em meia.'],
  ['p', 'purl', 'ponto tricô', 'Tecer o ponto em tricô.'],
  ['st, sts', 'stitch, stitches', 'ponto, pontos', ''],
  [
    'St st',
    'stockinette stitch',
    'ponto meia (malha)',
    'Meia no lado direito e tricô no avesso. Em circular, sempre meia.',
  ],
  ['RS', 'right side', 'lado direito', 'O lado que fica para fora.'],
  ['WS', 'wrong side', 'avesso', 'O lado que fica para dentro.'],
  ['rnd', 'round', 'volta', 'Uma carreira completa em circular.'],
  ['rep', 'repeat', 'repetir', ''],
  ['rem', 'remaining', 'restantes', ''],
  [
    'k2tog',
    'knit 2 together',
    '2 pontos juntos em meia',
    'Diminui 1 ponto, inclinado para a direita.',
  ],
  [
    'ssk',
    'slip, slip, knit',
    'diminuição para a esquerda',
    'Passe 2 pontos, um de cada vez, como se fosse meia. Teça os dois juntos pela alça de trás.',
  ],
  ['p2tog', 'purl 2 together', '2 pontos juntos em tricô', 'Diminui 1 ponto no avesso.'],
  ['yo', 'yarn over', 'laçada', 'Passe o fio sobre a agulha. Aumenta 1 ponto e abre um furinho.'],
  [
    'M1L',
    'make 1 left',
    'aumento para a esquerda',
    'Levante o fio entre os pontos, da frente para trás, e teça pela alça de trás.',
  ],
  [
    'M1R',
    'make 1 right',
    'aumento para a direita',
    'Levante o fio entre os pontos, de trás para a frente, e teça pela alça da frente.',
  ],
  [
    'kfb',
    'knit front and back',
    'aumento no mesmo ponto',
    'Teça em meia pela frente e por trás do mesmo ponto.',
  ],
  ['sl', 'slip', 'passar o ponto', 'Mude o ponto de agulha sem tecer.'],
  ['tbl', 'through back loop', 'pela alça de trás', ''],
  ['wyif', 'with yarn in front', 'com o fio na frente', ''],
  ['wyib', 'with yarn in back', 'com o fio atrás', ''],
  ['pm', 'place marker', 'colocar o marcador', ''],
  ['sm', 'slip marker', 'passar o marcador', 'Mude o marcador de agulha e continue.'],
  ['dpn', 'double-pointed needles', 'agulhas de duas pontas', ''],
  ['cn', 'cable needle', 'agulha auxiliar', 'Usada para cruzar tranças.'],
  ['MC, CC', 'main color, contrast color', 'cor principal, cor de contraste', ''],
];

/** [em português, sigla US, nome US, sigla UK, nome UK] */
export const CROCHET_TERMS: [string, string, string, string, string][] = [
  ['corrente', 'ch', 'chain', 'ch', 'chain'],
  ['ponto baixíssimo', 'sl st', 'slip stitch', 'ss', 'slip stitch'],
  ['ponto baixo', 'sc', 'single crochet', 'dc', 'double crochet'],
  ['meio ponto alto', 'hdc', 'half double crochet', 'htr', 'half treble'],
  ['ponto alto', 'dc', 'double crochet', 'tr', 'treble'],
  ['ponto alto duplo', 'tr', 'treble', 'dtr', 'double treble'],
  ['ponto alto triplo', 'dtr', 'double treble', 'trtr', 'triple treble'],
  ['laçada', 'yo', 'yarn over', 'yoh', 'yarn over hook'],
  ['aumento', 'inc', 'increase', 'inc', 'increase'],
  ['diminuição', 'dec', 'decrease', 'dec', 'decrease'],
  ['pular', 'sk', 'skip', 'miss', 'miss'],
  ['amostra', 'gauge', '', 'tension', ''],
];

/** [tecido, pontos por polegada, fios da meada, agulha de tapeçaria] */
export const CLOTH_GUIDE: [string, number, string, string][] = [
  ['Etamine 11 ct', 11, '3', '22'],
  ['Etamine 14 ct', 14, '2 (ou 3, para cobrir mais)', '24'],
  ['Etamine 16 ct', 16, '2', '26'],
  ['Etamine 18 ct', 18, '1 ou 2', '26 a 28'],
  ['Trama regular 28 ct, sobre 2 fios', 14, '2', '24 a 26'],
  ['Trama regular 32 ct, sobre 2 fios', 16, '2', '26'],
];

/** [em inglês, em português, o que é] */
export const CROSS_TERMS: [string, string, string][] = [
  [
    'cross stitch',
    'ponto cruz',
    'Dois meios pontos cruzados. Faça todos com a mesma perna por cima.',
  ],
  ['half stitch', 'meio ponto', 'Só uma das diagonais do X.'],
  ['quarter stitch', 'um quarto de ponto', 'Uma diagonal que para no centro do quadradinho.'],
  [
    'three-quarter stitch',
    'três quartos de ponto',
    'Um meio ponto mais um quarto. Serve para contornos curvos.',
  ],
  ['backstitch', 'ponto atrás', 'Linha contínua usada nos contornos.'],
  ['French knot', 'nó francês', 'Bolinha usada em olhos e detalhes.'],
  ['Aida', 'etamine', 'Tecido com furinhos já marcados.'],
  ['evenweave', 'tecido de trama regular', 'Mesma quantidade de fios nos dois sentidos.'],
  ['count (ct)', 'contagem', 'Quantos pontos cabem em 1 polegada (2,54 cm).'],
  ['over two', 'sobre 2 fios', 'Cada ponto cobre 2 fios do tecido.'],
  ['skein', 'meada', 'Costuma vir com 6 fios, que você separa.'],
  ['strand', 'fio', 'Cada um dos fios da meada.'],
  ['floss', 'linha de bordar', ''],
  ['chart', 'gráfico', 'Cada quadradinho é um ponto.'],
  ['key, legend', 'legenda', 'Liga cada símbolo à cor da linha.'],
  ['hoop', 'bastidor', 'Mantém o tecido esticado.'],
  ['tapestry needle', 'agulha de tapeçaria', 'Tem a ponta arredondada.'],
];

/** "4", "4mm" e "4.0 mm" são o mesmo tamanho. Texto livre, como "circular 80 cm", fica como está */
export function needleSize(text: string): string {
  const n = /^(\d+(?:[.,]\d+)?)\s*(?:mm)?$/i.exec(text.trim())?.[1];
  return n ? `${String(parseFloat(n.replace(',', '.'))).replace('.', ',')} mm` : text.trim();
}
