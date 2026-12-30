import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { BoardItem, TextAlign } from '../../../../shared/models';
import { Store, photoUrl } from '../../core/store';
import { count } from '../../core/text';
import { imagesOf } from '../../ui/files';
import { Icon } from '../../ui/icon';
import { ExportKind, exportDocument } from './document-export';
import { RichText } from './rich-text';
import { TextCommand, TextTools } from './text-tools';

const KINDS: { kind: ExportKind; label: string }[] = [
  { kind: 'pdf', label: 'PDF' },
  { kind: 'md', label: 'Markdown' },
  { kind: 'txt', label: 'Texto simples' },
];

/** Janela de escrita do documento, por cima do quadro */
@Component({
  selector: 'app-document-editor',
  imports: [Icon, RichText, TextTools],
  host: { '(document:pointerdown)': 'outsideMenu($event)' },
  template: `
    <dialog
      #dialog
      aria-label="Documento"
      (cancel)="escape($event)"
      (close)="closed.emit()"
      (pointerdown)="outside($event)"
    >
      <header>
        <span class="muted small">{{ words() }}</span>
        <input
          class="bare"
          aria-label="Título do documento"
          placeholder="Novo documento"
          [value]="item().title ?? ''"
          (input)="changed.emit({ patch: { title: $any($event.target).value }, group: 'titulo' })"
          (keydown.enter)="focusText()"
        />
        <div class="end">
          <button
            type="button"
            class="btn plain export"
            [attr.aria-expanded]="menu()"
            (click)="menu.set(!menu())"
          >
            Exportar
          </button>
          @if (menu()) {
            <div class="menu">
              @for (k of kinds; track k.kind) {
                <button type="button" (click)="save(k.kind)">{{ k.label }}</button>
              }
            </div>
          }
          <button
            type="button"
            class="icon-btn"
            aria-label="Fechar documento"
            title="Fechar (Esc)"
            (click)="dialog.close()"
          >
            <app-icon name="close" [size]="17" />
          </button>
        </div>
      </header>
      @if (saved()) {
        <p class="saved" role="status">
          {{ saved() }}
          <button type="button" class="link" (click)="saved.set('')">Fechar</button>
        </p>
      }
      <div class="body">
        <app-text-tools
          [full]="true"
          (command)="run($event)"
          (aligned)="align($event)"
          (photos)="addPhotos($event)"
        />
        <div class="page" (click)="focusEnd($event)">
          <div
            #text
            class="rich"
            contenteditable="true"
            role="textbox"
            aria-multiline="true"
            aria-label="Texto do documento"
            data-placeholder="Comece a escrever"
            [class.blank]="blank()"
            [appRichText]="item().html ?? ''"
            (edited)="changed.emit({ patch: $event, group: 'texto' })"
            (keydown)="tab($event)"
            (paste)="paste($event)"
            (drop)="drop($event)"
          ></div>
        </div>
      </div>
    </dialog>
  `,
  styles: `
    dialog {
      width: min(900px, 94vw);
      max-width: none;
      height: calc(100vh - 48px);
      max-height: none;
      margin: auto;
      padding: 0;
      border: 1px solid #3a3a3a;
      border-radius: 8px;
      background: var(--card);
      color: var(--text);
      box-shadow: 0 12px 40px #00000080;
      overflow: hidden;
    }
    dialog[open] {
      display: flex;
      flex-direction: column;
    }
    dialog::backdrop {
      background: #000000a6;
    }
    header {
      flex: none;
      display: grid;
      grid-template-columns: 1fr minmax(0, 2fr) 1fr;
      align-items: center;
      height: 56px;
      padding: 0 8px 0 24px;
      border-bottom: 1px solid #3a3a3a;
    }
    header input {
      height: 40px;
      outline: none;
      font-size: 16px;
      font-weight: 700;
      text-align: center;
      text-overflow: ellipsis;
    }
    .end {
      position: relative;
      display: flex;
      justify-content: flex-end;
    }
    .menu {
      position: absolute;
      z-index: 5;
      top: 46px;
      right: 40px;
      min-width: 160px;
      padding: 6px;
      border: 1px solid var(--field-line);
      border-radius: 8px;
      background: var(--panel);
      box-shadow: 0 6px 20px #00000099;
    }
    .menu button {
      display: block;
      width: 100%;
      min-height: 38px;
      padding: 0 10px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text);
      font: 400 15px var(--font);
      text-align: left;
    }
    .menu button:hover {
      background: var(--raised);
    }
    .saved {
      padding: 10px 24px;
      background: var(--raised);
      font-size: 14px;
      overflow-wrap: anywhere;
    }
    .body {
      flex: 1;
      min-height: 0;
      display: flex;
    }
    app-text-tools {
      flex: none;
      width: 84px;
      padding: 18px 0;
      overflow-y: auto;
      scrollbar-width: none;
    }
    .page {
      flex: 1;
      min-width: 0;
      padding: 28px 84px 80px 24px;
      overflow-y: auto;
      cursor: text;
    }
    .rich {
      position: relative;
      min-height: 60px;
      outline: none;
      font-size: 17px;
      line-height: 1.6;
      overflow-wrap: anywhere;
    }
    .blank::before {
      content: attr(data-placeholder);
      position: absolute;
      color: #8c8c8c;
      pointer-events: none;
    }
  `,
})
export class DocumentEditor {
  private readonly store = inject(Store);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly text = viewChild.required<ElementRef<HTMLElement>>('text');
  private readonly tools = viewChild.required(TextTools);
  readonly item = input.required<BoardItem>();
  readonly changed = output<{ patch: Partial<BoardItem>; group: string }>();
  readonly closed = output<void>();

  protected readonly kinds = KINDS;
  protected readonly menu = signal(false);
  /** O aviso comum do app ficaria atrás desta janela */
  protected readonly saved = signal('');
  protected readonly words = computed(() => wordCount(this.item().text));
  protected readonly blank = computed(
    () => !this.item().text.trim() && !/<(li|hr|img)/.test(this.item().html ?? ''),
  );

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.focusText();
    });
  }

  protected focusText(): void {
    const el = this.text().nativeElement;
    el.focus();
    if (el.contains(getSelection()?.anchorNode ?? null) && el.textContent) return;
    getSelection()?.selectAllChildren(el);
    getSelection()?.collapseToEnd();
  }
  /** Clicar no espaço vazio embaixo do texto continua do fim */
  protected focusEnd(event: Event): void {
    if (event.target !== event.currentTarget || !getSelection()?.isCollapsed) return;
    getSelection()?.selectAllChildren(this.text().nativeElement);
    getSelection()?.collapseToEnd();
    this.text().nativeElement.focus();
  }

  protected run(command: TextCommand): void {
    this.text().nativeElement.focus();
    document.execCommand(command.name, false, command.value);
  }
  protected align(side: TextAlign): void {
    this.run({
      name: { left: 'justifyLeft', center: 'justifyCenter', right: 'justifyRight' }[side],
    });
  }
  /** Tab muda o nível do item da lista. Fora dela, segue para o próximo botão */
  protected tab(event: KeyboardEvent): void {
    const at = getSelection()?.anchorNode;
    const el = at instanceof Element ? at : at?.parentElement;
    if (event.key !== 'Tab' || !el?.closest('li')) return;
    event.preventDefault();
    this.run({ name: event.shiftKey ? 'outdent' : 'indent' });
  }

  protected paste(event: ClipboardEvent): void {
    this.takeImages(event, event.clipboardData);
  }
  protected drop(event: DragEvent): void {
    this.takeImages(event, event.dataTransfer);
  }
  private takeImages(event: Event, data: DataTransfer | null): void {
    const images = imagesOf(data);
    if (!images.length) return;
    event.preventDefault();
    void this.addPhotos(images);
  }
  protected async addPhotos(files: File[]): Promise<void> {
    for (const file of files.filter((f) => f.type.startsWith('image/'))) {
      const { id } = await this.store.addFile(file);
      this.focusText();
      document.execCommand('insertImage', false, photoUrl(id));
    }
  }

  protected async save(kind: ExportKind): Promise<void> {
    this.menu.set(false);
    const { title, html, text } = this.item();
    const path = await exportDocument(
      kind,
      title?.trim() ?? '',
      // Do campo, e não dos dados, porque já passou pela limpeza de segurança
      this.text().nativeElement.innerHTML || (html ?? ''),
      text,
    ).catch(() => '');
    this.saved.set(
      path === null ? '' : path ? `Salvo em ${path}` : 'Não consegui salvar o arquivo.',
    );
  }

  /** Esc fecha primeiro o que estiver aberto dentro da janela */
  protected escape(event: Event): void {
    if (!this.tools().close() && !this.menu()) return;
    this.menu.set(false);
    event.preventDefault();
  }
  protected outside(event: Event): void {
    if (event.target === this.dialog().nativeElement) this.dialog().nativeElement.close();
  }
  protected outsideMenu(event: Event): void {
    if (!(event.target as Element).closest('.end')) this.menu.set(false);
  }
}

export function wordCount(text: string): string {
  return count(text.split(/\s+/).filter(Boolean).length, 'palavra', 'palavras');
}
