import type { Data, DataKey, FileRef } from './models';

export interface AppInfo {
  folder: string;
  /** Data ISO da última cópia de segurança, ou null */
  lastBackup: string | null;
  /** Avisos de carregamento (ex.: arquivo corrompido) */
  warnings: string[];
}

export interface OllamaRequest {
  host: string;
  model: string;
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
  /** JSON Schema da resposta */
  format: object;
}

export type OllamaReply = { ok: true; content: string } | { ok: false; error: string };
export type OllamaModels = { ok: true; models: string[] } | { ok: false; error: string };

/** Ponte entre a interface e o Electron: `window.atelie` */
export interface AtelieApi {
  load(): Promise<{ data: Data; info: AppInfo }>;
  save<K extends DataKey>(key: K, value: Data[K]): Promise<void>;
  /** Grava antes de a janela fechar */
  saveNow(changes: Partial<Data>): void;
  addFile(name: string, bytes: ArrayBuffer): Promise<FileRef>;
  openFile(id: string): Promise<string>;
  /** Pergunta onde salvar. Devolvem o caminho, ou null se cancelou */
  exportText(name: string, extension: 'md' | 'txt', content: string): Promise<string | null>;
  /** Imprime em PDF o que está na tela */
  exportPdf(name: string): Promise<string | null>;
  exportBackup(): Promise<string | null>;
  /** Recarrega a janela quando termina */
  importBackup(): Promise<string | null>;
  changeFolder(): Promise<string | null>;
  openFolder(): Promise<void>;
  ollamaChat(request: OllamaRequest): Promise<OllamaReply>;
  ollamaCancel(): Promise<void>;
  ollamaModels(host: string): Promise<OllamaModels>;
}
