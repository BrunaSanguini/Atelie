import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Preferences } from '../../../../shared/models';
import { Craft } from '../../core/catalog';
import { Store } from '../../core/store';
import { fold } from '../../core/text';
import { Icon } from '../../ui/icon';
import { Select } from '../../ui/select';
import { Shell } from '../../ui/shell';
import { Tabs } from '../../ui/tabs';

type OptionList = keyof Preferences['options'];

@Component({
  selector: 'app-settings',
  imports: [Shell, Tabs, Select, Icon, RouterLink],
  templateUrl: './settings.html',
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(420px, 1fr));
      gap: 20px;
      align-items: start;
    }
    .grid > div {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .folder {
      flex: 1;
      min-width: 0;
      padding: 11px 12px;
      border: 1px solid var(--field-line);
      border-radius: 6px;
      background: var(--bg);
      overflow-wrap: anywhere;
    }
    .swatch {
      width: 18px;
      height: 18px;
      border-radius: 5px;
    }
    .grow {
      flex: 1;
      width: auto;
    }
    .row {
      gap: 10px;
    }
    app-tabs {
      --tabs-bg: var(--bg);
    }
    .start {
      align-self: flex-start;
    }
  `,
})
export class Settings {
  protected readonly store = inject(Store);
  private readonly api = window.atelie;

  protected readonly backup = computed(() => this.store.preferences().backup);
  protected readonly ollama = computed(() => this.store.preferences().ollama);
  protected readonly backupNote = signal('');
  protected readonly folderNote = signal('');
  protected readonly working = signal(false);
  protected readonly lastBackup = computed(() => {
    const date = this.store.info().lastBackup;
    return date
      ? `Última cópia automática: ${new Date(date).toLocaleDateString('pt-BR')}`
      : 'Nenhuma cópia automática ainda';
  });

  // ---------------------------------------------------------------- backup e pasta

  protected setBackup(patch: Partial<Preferences['backup']>): void {
    this.store.setPreferences({ backup: { ...this.backup(), ...patch } });
  }
  protected async run(
    action: 'exportBackup' | 'importBackup' | 'changeFolder',
    note: typeof this.backupNote,
  ): Promise<void> {
    this.working.set(true);
    note.set('');
    try {
      note.set((await this.api[action]()) ?? '');
    } catch {
      note.set('Não deu certo. Confira se há espaço no disco e tente de novo.');
    }
    this.working.set(false);
  }
  protected openFolder(): void {
    void this.api.openFolder();
  }

  // ---------------------------------------------------------------- Ollama

  protected readonly models = signal<string[]>([]);
  protected readonly test = signal<{ ok: boolean; text: string } | null>(null);
  protected setOllama(patch: Partial<Preferences['ollama']>): void {
    this.store.setPreferences({ ollama: { ...this.ollama(), ...patch } });
    this.test.set(null);
  }
  protected async testOllama(): Promise<void> {
    const { host, model } = this.ollama();
    this.test.set({ ok: true, text: 'Testando…' });
    const answer = await this.api.ollamaModels(host);
    if (!answer.ok) return this.test.set({ ok: false, text: answer.error });
    this.models.set(answer.models);
    if (answer.models.some((m) => m === model || m === `${model}:latest`))
      this.test.set({ ok: true, text: `Conectado. ${model} está pronto.` });
    else if (answer.models.length)
      this.test.set({
        ok: false,
        text: `Conectado, mas ${model || 'o modelo'} não está instalado. Você tem: ${answer.models.join(', ')}.`,
      });
    else
      this.test.set({
        ok: false,
        text: `Conectado, mas sem nenhum modelo. No terminal, rode: ollama pull ${model || 'llama3.1:8b'}`,
      });
  }

  // ---------------------------------------------------------------- artesanatos

  protected up(craft: Craft): void {
    const order = this.store.crafts().map((c) => c.id);
    const at = order.indexOf(craft.id);
    [order[at - 1], order[at]] = [order[at], order[at - 1]];
    // As caixas voltam para o lugar da ordem nova
    this.store.setPreferences({
      craftOrder: order,
      positions: { ...this.store.preferences().positions, home: {} },
    });
  }

  // ---------------------------------------------------------------- listas de opções

  protected readonly tabs = [
    { id: 'brands', label: 'Marcas' },
    { id: 'fibers', label: 'Fibras' },
    { id: 'units', label: 'Unidades' },
  ];
  protected readonly tab = signal<OptionList>('brands');
  protected readonly options = computed(() => this.store.preferences().options[this.tab()]);
  protected addOption(field: HTMLInputElement): void {
    const value = field.value.trim();
    if (value && !this.options().some((o) => fold(o) === fold(value)))
      this.setOptions([...this.options(), value]);
    field.value = '';
  }
  protected removeOption(option: string): void {
    this.setOptions(this.options().filter((o) => o !== option));
  }
  private setOptions(list: string[]): void {
    this.store.setPreferences({
      options: { ...this.store.preferences().options, [this.tab()]: list },
    });
  }
}
