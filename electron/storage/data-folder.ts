import { randomUUID } from 'node:crypto';
import { promises as fs, renameSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { DATA_FILES, DATA_KEYS, Data, DataKey, EMPTY_DATA, FileRef } from '../../shared/models';
import { readJson, writeJson } from './json-file';

export const FILE_ID_RE = /^[a-f0-9-]{36}(\.[a-z0-9]{1,8})?$/;
const DAY = 24 * 60 * 60 * 1000;

/**
 * Pasta de dados do Ateliê:
 *   dados/     um JSON por assunto (projetos, materiais, listas…)
 *   arquivos/  fotos e receitas, com nome gerado
 *   copias/    cópias automáticas (.zip)
 */
export class DataFolder {
  private queue: Promise<unknown> = Promise.resolve();
  private problems = false;
  readonly warnings: string[] = [];

  constructor(readonly root: string) {}

  get dataDir(): string {
    return path.join(this.root, 'dados');
  }
  get filesDir(): string {
    return path.join(this.root, 'arquivos');
  }
  get copiesDir(): string {
    return path.join(this.root, 'copias');
  }

  async load(): Promise<Data> {
    for (const dir of [this.dataDir, this.filesDir, this.copiesDir])
      await fs.mkdir(dir, { recursive: true });
    this.warnings.length = 0;
    this.problems = false;
    const data = structuredClone(EMPTY_DATA) as unknown as Record<string, unknown>;
    for (const key of DATA_KEYS) {
      const { value, broken, missing } = await readJson(this.fileOf(key));
      if (missing) continue;
      if (broken || !sameShape(value, EMPTY_DATA[key])) {
        this.problems = true;
        this.warnings.push(
          `O arquivo ${DATA_FILES[key]} estava com erro. Guardei uma cópia dele na pasta de dados.`,
        );
        continue;
      }
      data[key] =
        key === 'preferences' ? { ...EMPTY_DATA.preferences, ...(value as object) } : value;
    }
    return data as unknown as Data;
  }

  /** Gravações em fila: nunca duas ao mesmo tempo */
  save<K extends DataKey>(key: K, value: Data[K]): Promise<void> {
    const run = () => writeJson(this.fileOf(key), value);
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Última gravação, com a janela fechando */
  saveSync(changes: Partial<Data>): void {
    for (const key of DATA_KEYS) {
      if (changes[key] === undefined) continue;
      const file = this.fileOf(key);
      writeFileSync(`${file}.fim`, JSON.stringify(changes[key], null, 1) + '\n', 'utf-8');
      renameSync(`${file}.fim`, file);
      // Uma gravação antiga ainda na fila poderia terminar depois desta: repete a mais nova no fim
      void this.save(key, changes[key]!);
    }
  }

  idle(): Promise<unknown> {
    return this.queue;
  }

  async addFile(name: string, bytes: Uint8Array): Promise<FileRef> {
    const ext = path.extname(name).toLowerCase();
    const id = randomUUID() + (/^\.[a-z0-9]{1,8}$/.test(ext) ? ext : '');
    await fs.mkdir(this.filesDir, { recursive: true });
    await fs.writeFile(path.join(this.filesDir, id), bytes);
    return { id, name };
  }

  /** Caminho de um arquivo guardado, ou null se o id não for válido */
  filePath(id: string): string | null {
    return FILE_ID_RE.test(id) ? path.join(this.filesDir, id) : null;
  }

  /**
   * Apaga fotos e receitas que nenhum dado usa mais. Espera um dia, e não apaga nada se algum
   * arquivo de dados estava com erro, porque aí não dá para saber o que está em uso.
   */
  async cleanFiles(data: Data): Promise<void> {
    if (this.problems) return;
    const used = JSON.stringify(data);
    for (const name of await fs.readdir(this.filesDir)) {
      if (!FILE_ID_RE.test(name) || used.includes(name)) continue;
      const file = path.join(this.filesDir, name);
      const { mtimeMs } = await fs.stat(file);
      if (Date.now() - mtimeMs > DAY) await fs.unlink(file).catch(() => undefined);
    }
  }

  private fileOf(key: DataKey): string {
    return path.join(this.dataDir, DATA_FILES[key]);
  }
}

function sameShape(value: unknown, model: unknown): boolean {
  return (
    typeof value === 'object' && value !== null && Array.isArray(value) === Array.isArray(model)
  );
}
