import {
  Directive,
  ElementRef,
  SecurityContext,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { imagesOf } from '../../ui/files';

/** Texto com formatação editado no próprio lugar. Use junto com `contenteditable` */
@Directive({
  selector: '[appRichText]',
  host: {
    '(input)': 'emit()',
    '(paste)': 'paste($event)',
    '(click)': 'openLink($event)',
  },
})
export class RichText {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly sanitizer = inject(DomSanitizer);
  readonly html = input.required<string>({ alias: 'appRichText' });
  readonly edited = output<{ html: string; text: string }>();
  private last: string | null = null;

  constructor() {
    // Só reescreve quando a mudança veio de fora (abrir, desfazer): reescrever tira o cursor do lugar
    effect(() => {
      const html = this.html();
      if (html === this.last) return;
      this.last = html;
      this.el.innerHTML = this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '';
    });
  }

  protected emit(): void {
    // O filtro de segurança tira `style` ao abrir de novo; o alinhamento sobrevive como atributo
    for (const el of this.el.querySelectorAll<HTMLElement>('[style]')) {
      const side = el.style.textAlign;
      if (side === 'center' || side === 'right') el.setAttribute('align', side);
      else if (side) el.removeAttribute('align');
      el.removeAttribute('style');
    }
    this.last = this.el.innerHTML;
    this.edited.emit({ html: this.last, text: this.el.innerText.trim() });
  }

  /** Cola só o texto, sem a aparência do site de origem */
  protected paste(event: ClipboardEvent): void {
    if (imagesOf(event.clipboardData).length) return;
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData?.getData('text/plain') ?? '');
  }

  /** Escrevendo, o link só abre com Ctrl, para dar para clicar e corrigir o texto */
  protected openLink(event: MouseEvent): void {
    const link = (event.target as Element).closest('a');
    if (!link) return;
    event.preventDefault();
    if (event.ctrlKey || event.metaKey) window.open(link.href);
  }
}

/** Notas antigas só têm texto puro */
export function toHtml(text: string): string {
  const box = document.createElement('div');
  for (const line of text ? text.split('\n') : []) {
    const row = box.appendChild(document.createElement('div'));
    if (line) row.textContent = line;
    else row.append(document.createElement('br'));
  }
  return box.innerHTML;
}
