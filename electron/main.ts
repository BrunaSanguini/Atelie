import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } from 'electron';
import { existsSync, promises as fs, readFileSync } from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AppInfo, OllamaRequest } from '../shared/api';
import { DATA_KEYS, Data, DataKey } from '../shared/models';
import * as ollama from './ollama';
import { autoBackup, backupName, exportTo, importFrom, lastBackup } from './storage/backup';
import { DataFolder } from './storage/data-folder';
import { writeJson } from './storage/json-file';

/**
 * Processo principal do Ateliê: a janela, a pasta de dados e o Ollama.
 * - Desenvolvimento (`--serve`): carrega o `ng serve` em http://localhost:4300
 * - App instalado: carrega o Angular compilado por atelie://app/
 */
const isServe = process.argv.includes('--serve');
const DEV_URL = 'http://localhost:4300';
const APP_URL = 'atelie://app/';
const BROWSER_DIR = path.join(__dirname, '..', '..', 'dist', 'atelie', 'browser');
/** Tipos que o Windows executaria ao abrir */
const BLOCKED = /\.(exe|bat|cmd|com|msi|ps1|vbs|js|jse|wsf|scr|lnk|reg|hta|jar)$/i;

app.setName('Atelie');
// Datas em dd/mm/aaaa nos campos, seja qual for o idioma do Windows
app.commandLine.appendSwitch('lang', 'pt-BR');
if (process.platform === 'win32') app.setAppUserModelId('dev.bru.atelie');

// Uma janela só: abrir de novo (pelo My Collection ou pelo atalho) traz a que já existe
if (!app.requestSingleInstanceLock()) app.exit(0);

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'atelie',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

let window: BrowserWindow | null = null;

// ------------------------------------------------------------------ pasta de dados

/** Guarda só onde está a pasta: %APPDATA%\Atelie\local.json */
const localFile = path.join(app.getPath('userData'), 'local.json');

function savedFolder(): string {
  const standard = process.env['ATELIE_PASTA'] || path.join(app.getPath('home'), '.atelie');
  try {
    const { folder } = JSON.parse(readFileSync(localFile, 'utf-8')) as { folder?: string };
    return folder && existsSync(folder) ? folder : standard;
  } catch {
    return standard;
  }
}

let folder = new DataFolder(savedFolder());

async function info(): Promise<AppInfo> {
  return { folder: folder.root, lastBackup: await lastBackup(folder), warnings: folder.warnings };
}

// ------------------------------------------------------------------ janela

function createWindow(): void {
  window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Ateliê',
    backgroundColor: '#1d1d1d',
    autoHideMenuBar: true,
    show: false,
    ...(app.isPackaged ? {} : { icon: path.join(__dirname, '..', '..', 'build', 'icon.png') }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  window.setMenu(null);
  window.once('ready-to-show', () => window?.show());
  window.on('closed', () => (window = null));

  // Links da internet abrem no navegador; a janela nunca sai do app
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(isServe ? DEV_URL : APP_URL)) event.preventDefault();
  });
  if (isServe) {
    window.webContents.on('before-input-event', (_, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') window?.webContents.toggleDevTools();
    });
  }
  void window.loadURL(isServe ? DEV_URL : APP_URL);
}

/** atelie://app/… → interface;  atelie://arquivos/<id> → fotos e receitas */
function serveFiles(): void {
  protocol.handle('atelie', async (request) => {
    const url = new URL(request.url);
    const name = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (url.hostname === 'arquivos') {
      const file = folder.filePath(name);
      return file && existsSync(file)
        ? net.fetch(pathToFileURL(file).toString())
        : new Response(null, { status: 404 });
    }
    const file = path.normalize(path.join(BROWSER_DIR, name));
    const inside = file.startsWith(BROWSER_DIR + path.sep) && path.extname(file) !== '';
    // Rotas do Angular (sem extensão) caem no index.html
    return net.fetch(
      pathToFileURL(inside ? file : path.join(BROWSER_DIR, 'index.html')).toString(),
    );
  });
}

// ------------------------------------------------------------------ pedidos da interface

function registerApi(): void {
  ipcMain.handle('data:load', async () => {
    const data = await folder.load();
    void folder
      .cleanFiles(data)
      .then(() => autoBackup(folder, data.preferences.backup))
      .catch((err) => console.error('[copia automática]', err));
    return { data, info: await info() };
  });
  ipcMain.handle('data:save', (_, key: DataKey, value: Data[DataKey]) => {
    if (!DATA_KEYS.includes(key)) throw new Error('Dado desconhecido');
    return folder.save(key, value);
  });
  ipcMain.on('data:save-now', (event, changes: Partial<Data>) => {
    try {
      folder.saveSync(changes);
    } catch (err) {
      console.error('[gravação final]', err);
    }
    event.returnValue = true;
  });

  ipcMain.handle('files:add', (_, name: string, bytes: ArrayBuffer) =>
    folder.addFile(String(name), new Uint8Array(bytes)),
  );
  ipcMain.handle('files:open', async (_, id: string) => {
    const file = folder.filePath(String(id));
    if (!file || !existsSync(file)) return 'O arquivo não está mais na pasta.';
    if (BLOCKED.test(file)) return 'Por segurança, este tipo de arquivo não abre por aqui.';
    return (await shell.openPath(file)) ? 'Nenhum programa abriu este arquivo.' : '';
  });

  ipcMain.handle('document:text', async (_, name: string, extension: string, content: string) => {
    const type = extension === 'md' ? 'md' : 'txt';
    const file = await askWhere(name, type);
    if (file) await fs.writeFile(file, String(content), 'utf8');
    return file;
  });
  ipcMain.handle('document:pdf', async (event, name: string) => {
    // Antes da janela de salvar, enquanto a cópia para impressão está na tela
    const pdf = await event.sender.printToPDF({
      pageSize: 'A4',
      margins: { top: 0.8, bottom: 0.8, left: 0.8, right: 0.8 },
      // Com o fundo, a margem da folha sai com a cor escura da janela
      printBackground: false,
    });
    const file = await askWhere(name, 'pdf');
    if (file) await fs.writeFile(file, pdf);
    return file;
  });

  ipcMain.handle('backup:export', async () => {
    const pick = await dialog.showSaveDialog(window!, {
      title: 'Exportar backup',
      defaultPath: path.join(app.getPath('documents'), backupName()),
      filters: [{ name: 'Backup do Ateliê', extensions: ['zip'] }],
    });
    if (pick.canceled || !pick.filePath) return null;
    await exportTo(folder, pick.filePath);
    return `Backup salvo em ${pick.filePath}`;
  });
  ipcMain.handle('backup:import', async () => {
    const pick = await dialog.showOpenDialog(window!, {
      title: 'Importar backup',
      properties: ['openFile'],
      filters: [{ name: 'Backup do Ateliê', extensions: ['zip'] }],
    });
    if (pick.canceled || !pick.filePaths[0]) return null;
    const { response } = await dialog.showMessageBox(window!, {
      type: 'warning',
      buttons: ['Trocar meus dados', 'Cancelar'],
      defaultId: 1,
      cancelId: 1,
      message: 'Trocar tudo o que está no Ateliê pelo backup?',
      detail: 'Antes, uma cópia do que você tem hoje fica guardada na pasta de cópias.',
    });
    if (response !== 0) return null;
    try {
      await exportTo(
        folder,
        path.join(folder.copiesDir, `antes-de-importar-${backupName().slice(7)}`),
      );
      await importFrom(folder, pick.filePaths[0]);
    } catch (err) {
      return err instanceof Error ? err.message : 'Não consegui importar.';
    }
    window?.webContents.reload();
    return 'Backup importado.';
  });

  ipcMain.handle('folder:open', () => shell.openPath(folder.root).then(() => undefined));
  ipcMain.handle('folder:change', changeFolder);

  ipcMain.handle('ollama:chat', (_, request: OllamaRequest) => ollama.chat(request));
  ipcMain.handle('ollama:cancel', () => ollama.cancel());
  ipcMain.handle('ollama:models', (_, host: string) => ollama.models(String(host)));
}

const FILE_TYPES = { pdf: 'PDF', md: 'Markdown', txt: 'Texto' };
async function askWhere(name: string, type: keyof typeof FILE_TYPES): Promise<string | null> {
  const safe = String(name)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  const pick = await dialog.showSaveDialog(window!, {
    title: 'Exportar documento',
    defaultPath: path.join(app.getPath('documents'), `${safe || 'Documento'}.${type}`),
    filters: [{ name: FILE_TYPES[type], extensions: [type] }],
  });
  return pick.canceled || !pick.filePath ? null : pick.filePath;
}

/** Copia os dados para a pasta nova. A antiga fica como está */
async function changeFolder(): Promise<string | null> {
  const pick = await dialog.showOpenDialog(window!, {
    title: 'Pasta dos arquivos do Ateliê',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (pick.canceled || !pick.filePaths[0]) return null;
  const chosen = pick.filePaths[0];
  const isData = existsSync(path.join(chosen, 'dados'));
  const target =
    isData || path.basename(chosen).toLowerCase() === 'atelie'
      ? chosen
      : path.join(chosen, 'Atelie');
  if (path.resolve(target) === path.resolve(folder.root)) return 'Essa já é a pasta atual.';
  if (path.resolve(target).startsWith(path.resolve(folder.root) + path.sep))
    return 'Escolha uma pasta fora da pasta atual.';
  if (existsSync(path.join(target, 'dados'))) {
    const { response } = await dialog.showMessageBox(window!, {
      type: 'question',
      buttons: ['Usar os dados dessa pasta', 'Cancelar'],
      defaultId: 1,
      cancelId: 1,
      message: 'Essa pasta já tem dados do Ateliê.',
      detail: 'O app passa a mostrar os dados que estão lá. Os de hoje continuam na pasta atual.',
    });
    if (response !== 0) return null;
  } else {
    try {
      await folder.idle();
      await fs.mkdir(target, { recursive: true });
      await fs.cp(folder.root, target, { recursive: true });
    } catch {
      return 'Não consegui copiar para essa pasta. Nada foi mudado.';
    }
  }
  await writeJson(localFile, { folder: target });
  folder = new DataFolder(target);
  window?.webContents.reload();
  return `Pasta trocada. A anterior continua no lugar.`;
}

// ------------------------------------------------------------------ início

app.on('second-instance', () => {
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.focus();
});
app.on('window-all-closed', () => app.quit());
let finished = false;
app.on('before-quit', (event) => {
  // Espera a última gravação terminar
  if (finished) return;
  event.preventDefault();
  void folder.idle().finally(() => {
    finished = true;
    app.quit();
  });
});

void app.whenReady().then(() => {
  serveFiles();
  registerApi();
  createWindow();
});
