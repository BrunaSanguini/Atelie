import { Injectable, computed, signal } from '@angular/core';
import type { AppInfo, AtelieApi } from '../../../shared/api';
import {
  Board,
  CraftId,
  Data,
  DataKey,
  EMPTY_DATA,
  Material,
  Preferences,
  Project,
} from '../../../shared/models';
import { BASE_CRAFTS, Craft } from './catalog';

declare global {
  interface Window {
    atelie: AtelieApi;
  }
}

interface HistoryEntry {
  before: Partial<Data>;
  after: Partial<Data>;
  /** Mudanças seguidas com o mesmo grupo viram uma só (ex.: digitar um nome) */
  group: string;
  at: number;
}

const HISTORY_LIMIT = 100;
const GROUP_MS = 1500;
const SAVE_DELAY = 150;
const EMPTY_BOARD: Board = { items: [], arrows: [], strokes: [], comments: [] };

/**
 * Todos os dados do app. As telas leem por signals e mudam por `change`, que grava no disco e
 * guarda o histórico de Desfazer e Refazer.
 */
@Injectable({ providedIn: 'root' })
export class Store {
  private readonly api = window.atelie;
  private readonly data = signal<Data>(EMPTY_DATA);
  private readonly past = signal<HistoryEntry[]>([]);
  private readonly future = signal<HistoryEntry[]>([]);
  private readonly unsaved = new Set<DataKey>();
  private timer = 0;

  readonly info = signal<AppInfo>({ folder: '', lastBackup: null, warnings: [] });
  readonly saveError = signal(false);

  readonly projects = computed(() => this.data().projects);
  readonly materials = computed(() => this.data().materials);
  readonly lists = computed(() => this.data().lists);
  readonly inbox = computed(() => this.data().inbox);
  readonly boards = computed(() => this.data().boards);
  readonly customCrafts = computed(() => this.data().crafts);
  readonly preferences = computed(() => this.data().preferences);
  readonly conversations = computed(() => this.data().conversations);
  readonly canUndo = computed(() => this.past().length > 0);
  readonly canRedo = computed(() => this.future().length > 0);

  /** Os três iniciais e os criados, na ordem escolhida em Configurações */
  readonly crafts = computed<Craft[]>(() => {
    const order = this.preferences().craftOrder;
    const at = (c: Craft) => (order.includes(c.id) ? order.indexOf(c.id) : order.length);
    const custom = this.customCrafts().map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      custom: c,
    }));
    return [...BASE_CRAFTS, ...custom].sort((a, b) => at(a) - at(b));
  });

  async load(): Promise<void> {
    const { data, info } = await this.api.load();
    this.data.set(data);
    this.info.set(info);
    window.addEventListener('beforeunload', () => this.saveNow());
  }

  craft(id: CraftId | undefined): Craft | undefined {
    return this.crafts().find((c) => c.id === id);
  }
  project(id: string): Project | undefined {
    return this.projects().find((p) => p.id === id);
  }
  board(id: CraftId): Board {
    return this.boards()[id] ?? EMPTY_BOARD;
  }

  // ---------------------------------------------------------------- mudanças

  /** Muda e entra no histórico. `group` junta mudanças seguidas em uma só */
  change(patch: Partial<Data>, group = ''): void {
    const before = this.pick(Object.keys(patch) as DataKey[]);
    const now = Date.now();
    const last = this.past().at(-1);
    if (group && last?.group === group && now - last.at < GROUP_MS) {
      this.past.update((p) => [
        ...p.slice(0, -1),
        { ...last, after: { ...last.after, ...patch }, at: now },
      ]);
    } else {
      this.past.update((p) =>
        [...p, { before, after: patch, group, at: now }].slice(-HISTORY_LIMIT),
      );
    }
    this.future.set([]);
    this.apply(patch);
  }

  /** Muda sem histórico: preferências, conversas e estado de tela */
  quiet(patch: Partial<Data>): void {
    this.apply(patch);
  }

  setPreferences(patch: Partial<Preferences>): void {
    this.quiet({ preferences: { ...this.preferences(), ...patch } });
  }

  updateProject(id: string, patch: Partial<Project>, group = ''): void {
    this.change(
      { projects: this.projects().map((p) => (p.id === id ? { ...p, ...patch } : p)) },
      group && `${id}:${group}`,
    );
  }
  updateMaterial(id: string, patch: Partial<Material>, group = ''): void {
    this.change(
      { materials: this.materials().map((m) => (m.id === id ? { ...m, ...patch } : m)) },
      group && `${id}:${group}`,
    );
  }
  updateBoard(id: CraftId, patch: Partial<Board>, group = ''): void {
    this.change(
      { boards: { ...this.boards(), [id]: { ...this.board(id), ...patch } } },
      group && `${id}:${group}`,
    );
  }

  undo(): void {
    const entry = this.past().at(-1);
    if (!entry) return;
    this.past.update((p) => p.slice(0, -1));
    this.future.update((f) => [...f, entry]);
    this.apply(entry.before);
  }
  redo(): void {
    const entry = this.future().at(-1);
    if (!entry) return;
    this.future.update((f) => f.slice(0, -1));
    this.past.update((p) => [...p, { ...entry, group: '' }]);
    this.apply(entry.after);
  }

  // ---------------------------------------------------------------- disco

  async addFile(file: File): Promise<{ id: string; name: string }> {
    return this.api.addFile(file.name || 'imagem.png', await file.arrayBuffer());
  }

  private pick(keys: DataKey[]): Partial<Data> {
    const all = this.data();
    return Object.fromEntries(keys.map((k) => [k, all[k]])) as Partial<Data>;
  }

  private apply(patch: Partial<Data>): void {
    this.data.update((d) => ({ ...d, ...patch }));
    for (const key of Object.keys(patch) as DataKey[]) this.unsaved.add(key);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.save(), SAVE_DELAY);
  }

  private async save(): Promise<void> {
    const keys = [...this.unsaved];
    this.unsaved.clear();
    const all = this.data();
    try {
      await Promise.all(keys.map((k) => this.api.save(k, all[k])));
      this.saveError.set(false);
    } catch {
      for (const key of keys) this.unsaved.add(key);
      this.saveError.set(true);
    }
  }

  private saveNow(): void {
    clearTimeout(this.timer);
    if (!this.unsaved.size) return;
    this.api.saveNow(this.pick([...this.unsaved]));
    this.unsaved.clear();
  }
}

/** Endereço de uma foto guardada */
export function photoUrl(id: string | null | undefined): string {
  return id ? `atelie://arquivos/${id}` : '';
}
