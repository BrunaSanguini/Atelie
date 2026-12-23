import { createWriteStream, promises as fs } from 'node:fs';
import * as path from 'node:path';
import { pipeline } from 'node:stream/promises';
import * as yauzl from 'yauzl';
import * as yazl from 'yazl';
import { DATA_FILES, Preferences } from '../../shared/models';
import type { DataFolder } from './data-folder';
import { FILE_ID_RE } from './data-folder';
import { renameWithRetry } from './json-file';

const AUTO_RE = /^atelie-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/;
const DAYS = { 'Todo dia': 1, 'Toda semana': 7, Nunca: Infinity } as const;

export function backupName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `atelie-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.zip`;
}

/** Zip com `dados/` e `arquivos/`. Grava em .parcial e renomeia no fim */
export async function exportTo(folder: DataFolder, target: string): Promise<void> {
  await folder.idle();
  const zip = new yazl.ZipFile();
  for (const name of Object.values(DATA_FILES)) {
    const file = path.join(folder.dataDir, name);
    if (await exists(file)) zip.addFile(file, `dados/${name}`);
  }
  for (const name of await fs.readdir(folder.filesDir)) {
    if (FILE_ID_RE.test(name))
      zip.addFile(path.join(folder.filesDir, name), `arquivos/${name}`, { compress: false });
  }
  zip.end();
  const partial = `${target}.parcial`;
  await pipeline(zip.outputStream, createWriteStream(partial));
  await renameWithRetry(partial, target);
}

/**
 * Troca os dados pelos do zip. Extrai e confere tudo numa pasta temporária antes de mexer no que
 * existe. Quem chama faz uma cópia de segurança antes.
 */
export async function importFrom(folder: DataFolder, zipPath: string): Promise<void> {
  const temp = path.join(folder.root, `importando-${Date.now()}`);
  const allowed = new Set(Object.values(DATA_FILES).map((n) => `dados/${n}`));
  try {
    await fs.mkdir(path.join(temp, 'dados'), { recursive: true });
    await fs.mkdir(path.join(temp, 'arquivos'), { recursive: true });
    let found = 0;
    await eachEntry(zipPath, async (name, open) => {
      const isFile = name.startsWith('arquivos/') && FILE_ID_RE.test(name.slice(9));
      if (!isFile && !allowed.has(name)) return;
      await pipeline(await open(), createWriteStream(path.join(temp, ...name.split('/'))));
      if (!isFile) found++;
    });
    if (!found) throw new Error('Este arquivo não é um backup do Ateliê.');
    for (const name of await fs.readdir(path.join(temp, 'dados'))) {
      try {
        JSON.parse(await fs.readFile(path.join(temp, 'dados', name), 'utf-8'));
      } catch {
        throw new Error(`O backup está danificado (${name}).`);
      }
    }
    await folder.idle();
    for (const name of await fs.readdir(path.join(temp, 'arquivos'))) {
      await renameWithRetry(path.join(temp, 'arquivos', name), path.join(folder.filesDir, name));
    }
    for (const name of Object.values(DATA_FILES)) {
      const from = path.join(temp, 'dados', name);
      const to = path.join(folder.dataDir, name);
      if (await exists(from)) await renameWithRetry(from, to);
      else await fs.rm(to, { force: true });
    }
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
}

/** Faz a cópia automática se já passou o tempo escolhido e apaga as mais antigas */
export async function autoBackup(folder: DataFolder, prefs: Preferences['backup']): Promise<void> {
  const copies = await listCopies(folder);
  const last = copies.at(-1);
  const age = last ? (Date.now() - (await fs.stat(last)).mtimeMs) / 86_400_000 : Infinity;
  const hasData =
    (await exists(path.join(folder.dataDir, DATA_FILES.preferences))) ||
    (await exists(path.join(folder.dataDir, DATA_FILES.projects)));
  if (hasData && prefs.every !== 'Nunca' && age >= DAYS[prefs.every])
    await exportTo(folder, path.join(folder.copiesDir, backupName()));
  for (const old of (await listCopies(folder)).slice(0, -Math.max(1, prefs.keep)))
    await fs.unlink(old).catch(() => undefined);
}

export async function lastBackup(folder: DataFolder): Promise<string | null> {
  const last = (await listCopies(folder)).at(-1);
  return last ? (await fs.stat(last)).mtime.toISOString() : null;
}

async function listCopies(folder: DataFolder): Promise<string[]> {
  const names = await fs.readdir(folder.copiesDir).catch(() => [] as string[]);
  return names
    .filter((n) => AUTO_RE.test(n))
    .sort()
    .map((n) => path.join(folder.copiesDir, n));
}

async function exists(file: string): Promise<boolean> {
  return fs.access(file).then(
    () => true,
    () => false,
  );
}

function eachEntry(
  zipPath: string,
  visit: (name: string, open: () => Promise<NodeJS.ReadableStream>) => Promise<void>,
): Promise<void> {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zip) => {
      if (err || !zip) return reject(new Error('Não consegui abrir este arquivo zip.'));
      zip.on('error', reject);
      zip.on('end', () => resolve());
      zip.on('entry', (entry: yauzl.Entry) => {
        const open = () =>
          new Promise<NodeJS.ReadableStream>((ok, no) =>
            zip.openReadStream(entry, (e, stream) => (e || !stream ? no(e) : ok(stream))),
          );
        visit(entry.fileName, open).then(
          () => zip.readEntry(),
          (e) => {
            zip.close();
            reject(e);
          },
        );
      });
      zip.readEntry();
    });
  });
}
