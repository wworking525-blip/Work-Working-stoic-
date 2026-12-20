export interface SafeFetchOptions extends RequestInit {
  /** Request timeout in milliseconds (defaults to 15000ms). */
  timeoutMs?: number;
}

export interface SafeFetchResult<T = any> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  isTimeout?: boolean;
  isRateLimited?: boolean;
  isServiceUnavailable?: boolean;
}

function buildFriendlyHttpError(status: number, serverMessage?: string): string {
  if (status === 429) {
    return serverMessage || 'Server is handling high traffic right now (429). Please wait a moment and try again.';
  }
  if (status === 503) {
    return serverMessage || 'Service temporarily busy (503). Falling back or try again shortly.';
  }
  if (status >= 500) {
    return serverMessage || `Server error (HTTP ${status}). Please try again shortly.`;
  }
  return serverMessage || `Request failed (HTTP ${status}).`;
}

async function tryParseJsonText(rawText: string): Promise<{ parsed?: any; valid: boolean }> {
  if (!rawText || !rawText.trim()) return { valid: false };
  try {
    return { parsed: JSON.parse(rawText), valid: true };
  } catch {
    return { valid: false };
  }
}

/**
 * Performs a timeout-protected fetch that safely handles 429/503/non-2xx
 * statuses and non-JSON or malformed JSON responses without throwing.
 */
export async function safeFetchJson<T = any>(
  url: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResult<T>> {
  const { timeoutMs = 15000, signal: externalSignal, ...fetchOptions } = options;

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      return { ok: false, status: 0, error: 'Request cancelled.' };
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const rawText = await res.text().catch(() => '');
    const { parsed, valid } = await tryParseJsonText(rawText);

    if (!res.ok) {
      const serverMsg =
        valid && parsed && typeof parsed === 'object'
          ? parsed.error || parsed.message
          : undefined;
      return {
        ok: false,
        status: res.status,
        data: valid ? (parsed as T) : undefined,
        isRateLimited: res.status === 429,
        isServiceUnavailable: res.status === 503,
        error: buildFriendlyHttpError(res.status, serverMsg),
      };
    }

    if (valid) {
      return {
        ok: true,
        status: res.status,
        data: parsed as T,
      };
    }

    return {
      ok: false,
      status: res.status,
      error: contentType.includes('application/json')
        ? 'Received malformed JSON from server.'
        : 'Received unexpected non-JSON response from server.',
    };
  } catch (err: any) {
    if (timedOut || err?.name === 'TimeoutError') {
      return {
        ok: false,
        status: 0,
        isTimeout: true,
        error: 'Request timed out because the server is busy. Please try again.',
      };
    }
    if (err?.name === 'AbortError') {
      return {
        ok: false,
        status: 0,
        error: 'Request cancelled.',
      };
    }
    return {
      ok: false,
      status: 0,
      error: err?.message || 'Network connection unavailable.',
    };
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
