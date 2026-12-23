import { promises as fs } from 'node:fs';
import * as path from 'node:path';

/**
 * Lê um JSON. Se estiver corrompido, guarda uma cópia (.corrompido-<data>.json) e devolve null.
 * `missing` diz se o arquivo ainda não existe.
 */
export async function readJson(
  file: string,
): Promise<{ value: unknown; broken: boolean; missing: boolean }> {
  let raw: string;
  try {
    raw = await fs.readFile(file, 'utf-8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT')
      return { value: null, broken: false, missing: true };
    throw err;
  }
  try {
    return { value: JSON.parse(raw), broken: false, missing: false };
  } catch {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    await fs
      .copyFile(file, file.replace(/\.json$/, `.corrompido-${stamp}.json`))
      .catch(() => undefined);
    return { value: null, broken: true, missing: false };
  }
}

/** Grava em .tmp e renomeia: o arquivo nunca fica pela metade */
export async function writeJson(file: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 1) + '\n', 'utf-8');
  await renameWithRetry(tmp, file);
}

/** No Windows o rename pode falhar por alguns ms se o antivírus estiver lendo o arquivo */
export async function renameWithRetry(from: string, to: string, attempts = 6): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code ?? '';
      if (i >= attempts - 1 || !['EPERM', 'EBUSY', 'EACCES'].includes(code)) throw err;
      await new Promise((r) => setTimeout(r, 50 * (i + 1)));
    }
  }
}
