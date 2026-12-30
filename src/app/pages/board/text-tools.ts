import { Component, computed, input, output, signal } from '@angular/core';
import type { TextAlign } from '../../../../shared/models';
import { IconName } from '../../core/catalog';
import { pickedFiles } from '../../ui/files';
import { Icon } from '../../ui/icon';

export interface TextCommand {
  name: string;
  value?: string;
  /** Escreve no cursor, em vez de mudar o que já está escrito */
  insert?: boolean;
}
type Panel = 'estilo' | 'inserir' | 'link';

const MARKS: { name: string; label: string; letter: string; keys: string }[] = [
  { name: 'bold', label: 'Negrito', letter: 'B', keys: ' (Ctrl+B)' },
  { name: 'italic', label: 'Itálico', letter: 'I', keys: ' (Ctrl+I)' },
  { name: 'strikeThrough', label: 'Riscado', letter: 'S', keys: '' },
  { name: 'underline', label: 'Sublinhado', letter: 'U', keys: ' (Ctrl+U)' },
];
const LISTS: { name: string; label: string; icon: IconName }[] = [
  { name: 'insertUnorderedList', label: 'Lista com marcadores', icon: 'bullets' },
  { name: 'insertOrderedList', label: 'Lista numerada', icon: 'numbers' },
];
const LEVELS: { name: string; label: string; icon: IconName }[] = [
  { name: 'indent', label: 'Aumentar o recuo do item (Tab)', icon: 'indent' },
  { name: 'outdent', label: 'Diminuir o recuo do item (Shift+Tab)', icon: 'outdent' },
];
const BLOCKS = [
  { value: 'h2', label: 'Título grande' },
  { value: 'h3', label: 'Título' },
  { value: 'div', label: 'Texto normal' },
  { value: 'h6', label: 'Texto pequeno' },
];
const ON_LIGHT: [string, string][] = [
  ['Vermelho', '#b3261e'],
  ['Verde', '#2f6b3a'],
  ['Azul', '#2b5aa8'],
  ['Preto', '#2b2b2b'],
  ['Branco', '#ffffff'],
];
/** O documento tem fundo escuro */
const ON_DARK: [string, string][] = [
  ['Rosa', '#e3b7be'],
  ['Amarelo', '#e2c68a'],
  ['Verde', '#bcd0a6'],
  ['Azul', '#a9c1ee'],
  ['Branco', '#f2f2f2'],
];
const NEXT: Record<TextAlign, TextAlign> = { left: 'center', center: 'right', right: 'left' };
const ALIGN_LABEL: Record<TextAlign, string> = {
  left: 'à esquerda',
  center: 'no centro',
  right: 'à direita',
};

/** Botões de formatação de texto, usados na nota e no documento */
@Component({
  selector: 'app-text-tools',
  imports: [Icon],
  host: {
    '(mousedown)': 'keepFocus($event)',
    '(document:pointerdown)': 'outside($event)',
    '(document:selectionchange)': 'read()',
  },
  templateUrl: './text-tools.html',
  styleUrls: ['../../ui/tool.css', './format-bar.css'],
})
export class TextTools {
  /** Alinhamento do item inteiro. Sem valor, vale o do parágrafo em que está o cursor */
  readonly align = input<TextAlign>();
  /** Documento: tem recuo de lista e fotos no meio do texto */
  readonly full = input(false);
  readonly command = output<TextCommand>();
  readonly aligned = output<TextAlign>();
  readonly photos = output<File[]>();

  protected readonly marks = MARKS;
  protected readonly lists = LISTS;
  protected readonly levels = LEVELS;
  protected readonly blocks = BLOCKS;
  protected readonly textColors = computed(() => (this.full() ? ON_DARK : ON_LIGHT));
  protected readonly alignLabel = ALIGN_LABEL;

  protected readonly panel = signal<Panel | null>(null);
  protected readonly place = signal({ top: 0, left: 0 });
  protected readonly on = signal<ReadonlySet<string>>(new Set());
  protected readonly hasText = signal(false);
  protected readonly side = computed<TextAlign>(
    () =>
      this.align() ??
      (this.on().has('justifyCenter')
        ? 'center'
        : this.on().has('justifyRight')
          ? 'right'
          : 'left'),
  );
  private range: Range | null = null;

  /** Fecha o que estiver aberto. Devolve se havia algo */
  close(): boolean {
    const open = !!this.panel();
    this.panel.set(null);
    return open;
  }

  /** Lê a formatação de onde está o cursor */
  protected read(): void {
    const selection = getSelection();
    const inside = field(selection?.anchorNode);
    this.hasText.set(!!inside && !selection!.isCollapsed);
    if (!inside) return this.on.set(new Set());
    const names = [...MARKS, ...LISTS].map((m) => m.name);
    const on = [...names, 'justifyCenter', 'justifyRight'].filter((n) =>
      document.queryCommandState(n),
    );
    const at = element(selection!.anchorNode);
    if (at?.closest('a')) on.push('link');
    if (at?.closest('li')) on.push('item');
    on.push(document.queryCommandValue('formatBlock') || 'div');
    this.on.set(new Set(on));
  }

  protected toggle(panel: Panel, event: Event): void {
    const r = (event.currentTarget as Element).getBoundingClientRect();
    this.place.set({
      top: Math.max(52, Math.min(r.top, innerHeight - 340)),
      left: Math.max(77, r.right + 8),
    });
    this.panel.update((p) => (p === panel ? null : panel));
  }
  protected run(name: string, value?: string, insert = false): void {
    this.panel.set(null);
    this.command.emit({ name, value, insert });
    this.read();
  }
  protected today(): void {
    this.run('insertText', new Date().toLocaleDateString('pt-BR'), true);
  }
  protected pick(event: Event): void {
    this.panel.set(null);
    this.photos.emit(pickedFiles(event));
  }
  protected nextAlign(): void {
    this.aligned.emit(NEXT[this.side()]);
    this.read();
  }

  // Digitar o endereço tira a seleção do texto, então ela é guardada e devolvida
  protected openLink(event: Event): void {
    if (this.on().has('link')) return this.run('unlink');
    this.range = getSelection()!.getRangeAt(0).cloneRange();
    this.toggle('link', event);
  }
  protected setLink(event: Event, address: string): void {
    event.preventDefault();
    const url = address.trim();
    const range = this.range;
    if (!url || !range) return;
    field(range.startContainer)?.focus();
    const selection = getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    this.run('createLink', /^(https?:|mailto:)/i.test(url) ? url : `https://${url}`);
  }

  /** Clicar na barra não pode tirar o cursor do texto */
  protected keepFocus(event: MouseEvent): void {
    if (!(event.target as Element).closest('input')) event.preventDefault();
  }
  protected outside(event: Event): void {
    if (!(event.target as Element).closest('app-text-tools')) this.panel.set(null);
  }
}

function element(node: Node | null | undefined): Element | null {
  return node instanceof Element ? node : (node?.parentElement ?? null);
}
function field(node: Node | null | undefined): HTMLElement | null {
  return element(node)?.closest<HTMLElement>('[contenteditable=true]') ?? null;
}
