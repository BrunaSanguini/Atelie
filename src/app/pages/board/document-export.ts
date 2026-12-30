export type ExportKind = 'pdf' | 'md' | 'txt';

/** Formatação da nota e do documento em Markdown */
export function toMarkdown(html: string): string {
  const root = new DOMParser().parseFromString(html, 'text/html').body;
  return blocks(root)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const BLOCK = /^(DIV|P|H[1-6]|UL|OL|HR|BLOCKQUOTE)$/;

function blocks(parent: Node): string {
  let out = '';
  for (const node of parent.childNodes) {
    if (!(node instanceof Element) || !BLOCK.test(node.tagName)) {
      out += inline(node);
      continue;
    }
    if (out && !out.endsWith('\n')) out += '\n\n';
    if (/^H[1-6]$/.test(node.tagName)) {
      const level = { H2: '# ', H3: '## ' }[node.tagName] ?? '';
      out += `${level}${children(node, true).trim()}\n\n`;
    } else if (node.tagName === 'HR') out += '---\n\n';
    else if (node.tagName === 'UL' || node.tagName === 'OL') out += `${list(node, '')}\n`;
    else out += `${blocks(node).trim()}\n\n`;
  }
  return out;
}

function list(parent: Element, indent: string): string {
  let out = '';
  let n = 0;
  for (const node of parent.children) {
    // O navegador guarda a lista de dentro ao lado do item, e não dentro dele
    if (/^[UO]L$/.test(node.tagName)) {
      out += list(node, indent + '   ');
      continue;
    }
    const inner = [...node.children].filter((c) => /^[UO]L$/.test(c.tagName));
    const own = node.cloneNode(true) as Element;
    own.querySelectorAll('ul, ol').forEach((x) => x.remove());
    out += `${indent}${parent.tagName === 'OL' ? `${++n}.` : '-'} ${children(own).trim()}\n`;
    for (const sub of inner) out += list(sub, indent + '   ');
  }
  return out;
}

function children(node: Node, heading = false): string {
  return [...node.childNodes].map((c) => inline(c, heading)).join('');
}
function inline(node: Node, heading = false): string {
  if (!(node instanceof Element)) return (node.textContent ?? '').replace(/([\\*_`[\]])/g, '\\$1');
  if (node.tagName === 'BR') return '\n';
  if (node.tagName === 'IMG') return '';
  const text = children(node, heading);
  if (!text.trim()) return text;
  // As marcas precisam encostar no texto, sem espaço
  const wrap = (mark: string) => text.replace(/^(\s*)([^]*?)(\s*)$/, `$1${mark}$2${mark}$3`);
  switch (node.tagName) {
    case 'B':
    case 'STRONG':
      return heading ? text : wrap('**');
    case 'I':
    case 'EM':
      return wrap('*');
    case 'S':
    case 'STRIKE':
    case 'DEL':
      return wrap('~~');
    case 'A':
      return `[${text}](${node.getAttribute('href')})`;
    default:
      return text;
  }
}

/** Salva o documento. Devolve o caminho, ou null se foi cancelado */
export async function exportDocument(
  kind: ExportKind,
  title: string,
  html: string,
  text: string,
): Promise<string | null> {
  const name = title || 'Documento';
  if (kind === 'md')
    return window.atelie.exportText(name, 'md', `# ${name}\n\n${toMarkdown(html)}\n`);
  if (kind === 'txt') return window.atelie.exportText(name, 'txt', `${name}\n\n${text}\n`);

  // O PDF é a própria página impressa: só esta cópia aparece (veja "impressão" em styles.css)
  const page = document.createElement('article');
  page.id = 'imprimir';
  page.className = 'rich';
  const heading = page.appendChild(document.createElement('h1'));
  heading.textContent = name;
  const body = page.appendChild(document.createElement('div'));
  body.innerHTML = html;
  document.body.append(page);
  try {
    await Promise.all([...page.querySelectorAll('img')].map((i) => i.decode().catch(() => null)));
    return await window.atelie.exportPdf(name);
  } finally {
    page.remove();
  }
}
