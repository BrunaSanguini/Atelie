// Junta release/win-unpacked em um zip e grava o .sha256 ao lado. São os dois arquivos que o
// My Collection procura na release do GitHub para oferecer o botão Atualizar.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, promises as fs } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import yazl from 'yazl';

const { version } = JSON.parse(await fs.readFile('package.json', 'utf8'));
const source = path.join('release', 'win-unpacked');
if (!existsSync(path.join(source, 'Atelie.exe'))) throw new Error(`Não achei o app em ${source}.`);
const name = `atelie-${version}-windows-x64.zip`;
const target = path.join('release', name);

const zip = new yazl.ZipFile();
const entries = await fs.readdir(source, { recursive: true, withFileTypes: true });
for (const entry of entries.filter((e) => e.isFile())) {
  const file = path.join(entry.parentPath, entry.name);
  zip.addFile(file, path.posix.join('Atelie', ...path.relative(source, file).split(path.sep)));
}
zip.end();
await pipeline(zip.outputStream, createWriteStream(target));

const hash = createHash('sha256');
await pipeline(createReadStream(target), hash);
await fs.writeFile(`${target}.sha256`, `${hash.digest('hex')}  ${name}\n`);
console.log(`Pronto para a release v${version}:\n  ${target}\n  ${target}.sha256`);
