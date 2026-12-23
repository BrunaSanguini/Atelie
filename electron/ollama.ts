import type { OllamaModels, OllamaReply, OllamaRequest } from '../shared/api';

const CHAT_TIMEOUT = 180_000;
let current: AbortController | null = null;

function address(host: string, route: string): string {
  const url = new URL(host.trim());
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Endereço inválido');
  return new URL(route, url).toString();
}

/** As chamadas saem do processo principal: o Ollama recusa pedidos vindos de uma página */
export async function chat(request: OllamaRequest): Promise<OllamaReply> {
  current?.abort();
  const abort = (current = new AbortController());
  const timer = setTimeout(() => abort.abort(), CHAT_TIMEOUT);
  try {
    const response = await fetch(address(request.host, '/api/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: request.model,
        messages: request.messages,
        format: request.format,
        stream: false,
        options: { temperature: 0.2 },
      }),
      signal: abort.signal,
    });
    const body = (await response.json()) as { message?: { content?: string }; error?: string };
    if (!response.ok)
      return {
        ok: false,
        error:
          response.status === 404
            ? `O modelo ${request.model} não está instalado no Ollama.`
            : (body.error ?? `Erro ${response.status}`),
      };
    return { ok: true, content: body.message?.content ?? '' };
  } catch {
    return {
      ok: false,
      error: abort.signal.aborted
        ? 'cancelado'
        : 'O Ollama não respondeu. Confira se ele está aberto.',
    };
  } finally {
    clearTimeout(timer);
    if (current === abort) current = null;
  }
}

export function cancel(): void {
  current?.abort();
}

export async function models(host: string): Promise<OllamaModels> {
  try {
    const response = await fetch(address(host, '/api/tags'), {
      signal: AbortSignal.timeout(5_000),
    });
    const body = (await response.json()) as { models?: { name: string }[] };
    return { ok: true, models: (body.models ?? []).map((m) => m.name) };
  } catch {
    return {
      ok: false,
      error: 'O Ollama não respondeu nesse endereço. Confira se ele está aberto.',
    };
  }
}
