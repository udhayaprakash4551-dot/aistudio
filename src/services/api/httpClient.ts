import { APP_CONFIG } from '@/src/config/app';
import { authService } from '@/src/services/firebase/authService';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode: number,
    code = 'API_ERROR',
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

interface ErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
  };
}

const PUBLIC_API_PATHS = new Set(['/health', '/ai/status']);
const RETRYABLE_HTTP_STATUSES = new Set([502, 503, 504]);
const DEFAULT_TIMEOUT_MS = 35_000;
const LONG_TIMEOUT_MS = 110_000;

function isPublicApiPath(path: string): boolean {
  const cleanPath = path.split('?')[0];
  return PUBLIC_API_PATHS.has(cleanPath);
}

function getTimeoutForPath(path: string): number {
  if (
    path.startsWith('/ai/') ||
    path.startsWith('/knowledge/ask') ||
    path.startsWith('/knowledge/extract') ||
    path.startsWith('/proactive/')
  ) {
    return LONG_TIMEOUT_MS;
  }
  return DEFAULT_TIMEOUT_MS;
}

function isRetryableMethod(method?: string): boolean {
  const upper = (method ?? 'GET').toUpperCase();
  return upper === 'GET' || upper === 'HEAD' || upper === 'DELETE';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted && !externalSignal?.aborted) {
      throw new ApiClientError(
        'The server took too long to respond. Please try again.',
        504,
        'REQUEST_TIMEOUT'
      );
    }
    throw new ApiClientError(
      'Network connection interrupted while contacting the Echo API server.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function getAuthHeaders(
  path: string,
  existing?: HeadersInit,
  forceRefresh = false
): Promise<Headers> {
  const headers = new Headers(existing);
  if (forceRefresh) {
    headers.delete('Authorization');
  }

  if (!headers.has('Authorization')) {
    const token = await authService.getIdToken(forceRefresh);
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    } else if (!isPublicApiPath(path)) {
      throw new ApiClientError(
        'Authentication required. Please sign in to continue.',
        401,
        'AUTH_REQUIRED'
      );
    }
  }
  return headers;
}

export async function apiRequest<TResponse>(
  path: string,
  options: RequestInit = {}
): Promise<TResponse> {
  const url = `${APP_CONFIG.apiBaseUrl}${path}`;
  const timeoutMs = getTimeoutForPath(path);
  const maxRetries = isRetryableMethod(options.method) ? 2 : 1;

  const executeRequest = async (forceRefresh: boolean): Promise<Response> => {
    const headers = await getAuthHeaders(path, options.headers, forceRefresh);

    if (
      options.body &&
      !(options.body instanceof FormData) &&
      !headers.has('Content-Type')
    ) {
      headers.set('Content-Type', 'application/json');
    }

    return fetchWithTimeout(url, { ...options, headers }, timeoutMs);
  };

  let response: Response | null = null;
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      response = await executeRequest(false);

      // Force-refresh Firebase ID token once on 401
      if (response.status === 401 && !isPublicApiPath(path)) {
        response = await executeRequest(true);
      }

      if (
        RETRYABLE_HTTP_STATUSES.has(response.status) &&
        attempt < maxRetries
      ) {
        await sleep(350 * (attempt + 1));
        continue;
      }

      break;
    } catch (error) {
      lastError = error;
      const isTransientNetwork =
        error instanceof ApiClientError &&
        (error.code === 'NETWORK_ERROR' || error.statusCode === 504);

      if (!isTransientNetwork || attempt >= maxRetries) {
        throw error;
      }
      await sleep(350 * (attempt + 1));
    }
  }

  if (!response) {
    throw (
      lastError ??
      new ApiClientError(
        'Unable to reach the Echo API server.',
        0,
        'NETWORK_ERROR'
      )
    );
  }

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  let payload: unknown = null;
  if (isJson) {
    try {
      payload = (await response.json()) as unknown;
    } catch {
      payload = null;
    }
  } else if (response.status !== 204) {
    const rawText = await response.text().catch(() => '');
    if (rawText.trim().startsWith('{') || rawText.trim().startsWith('[')) {
      try {
        payload = JSON.parse(rawText) as unknown;
      } catch {
        payload = null;
      }
    }
  }

  if (!response.ok) {
    const errBody = payload as ErrorEnvelope | null;
    throw new ApiClientError(
      errBody?.error?.message ?? `Request failed with status ${response.status}.`,
      response.status,
      errBody?.error?.code ?? 'HTTP_ERROR',
      errBody?.error?.details
    );
  }

  if (payload === null && response.status !== 204) {
    throw new ApiClientError(
      'Received an empty or invalid response from the server. Please try again.',
      502,
      'INVALID_API_RESPONSE'
    );
  }

  return payload as TResponse;
}

/**
 * Performs an authenticated binary/text fetch against the API, returning the Blob and MIME type.
 */
export async function apiFetchBlob(
  path: string
): Promise<{ blob: Blob; contentType: string }> {
  const url = `${APP_CONFIG.apiBaseUrl}${path}`;

  const executeFetch = async (forceRefresh: boolean): Promise<Response> => {
    const headers = await getAuthHeaders(path, undefined, forceRefresh);
    return fetchWithTimeout(url, { headers }, LONG_TIMEOUT_MS);
  };

  let response: Response | null = null;
  for (let attempt = 0; attempt <= 2; attempt += 1) {
    try {
      response = await executeFetch(false);
      if (response.status === 401 && !isPublicApiPath(path)) {
        response = await executeFetch(true);
      }
      if (RETRYABLE_HTTP_STATUSES.has(response.status) && attempt < 2) {
        await sleep(350 * (attempt + 1));
        continue;
      }
      break;
    } catch (error) {
      if (attempt >= 2) {
        throw error;
      }
      await sleep(350 * (attempt + 1));
    }
  }

  if (!response) {
    throw new ApiClientError('Unable to reach the Echo API server.', 0, 'NETWORK_ERROR');
  }

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const errBody = contentType.includes('application/json')
      ? ((await response.json().catch(() => null)) as ErrorEnvelope | null)
      : null;
    throw new ApiClientError(
      errBody?.error?.message ?? `Unable to load file (${response.status}).`,
      response.status,
      errBody?.error?.code ?? 'FILE_FETCH_ERROR'
    );
  }

  const blob = await response.blob();
  return {
    blob,
    contentType: response.headers.get('content-type') ?? blob.type,
  };
}

function sendAuthenticatedXhrUpload<TResponse>(
  url: string,
  formData: FormData,
  token: string,
  onProgress?: (percent: number) => void
): Promise<TResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.timeout = LONG_TIMEOUT_MS;
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let parsed: unknown = null;
      try {
        parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (parsed === null) {
          reject(
            new ApiClientError(
              'Server returned an empty upload response. Please retry.',
              502,
              'INVALID_UPLOAD_RESPONSE'
            )
          );
          return;
        }
        onProgress?.(100);
        resolve(parsed as TResponse);
        return;
      }

      const errBody = parsed as ErrorEnvelope | null;
      reject(
        new ApiClientError(
          errBody?.error?.message ?? `Upload failed with status ${xhr.status}.`,
          xhr.status,
          errBody?.error?.code ?? 'UPLOAD_FAILED',
          errBody?.error?.details
        )
      );
    };

    xhr.ontimeout = () => {
      reject(
        new ApiClientError(
          'The file upload timed out. Please try again.',
          504,
          'REQUEST_TIMEOUT'
        )
      );
    };

    xhr.onabort = () => {
      reject(
        new ApiClientError(
          'The file upload was cancelled.',
          0,
          'UPLOAD_ABORTED'
        )
      );
    };

    xhr.onerror = () => {
      reject(
        new ApiClientError(
          'Network error interrupted the file upload.',
          0,
          'NETWORK_ERROR'
        )
      );
    };

    xhr.send(formData);
  });
}

/**
 * Performs a multipart/form-data upload using XMLHttpRequest to emit real transfer progress events
 * with Firebase Bearer authentication, automatic retry on stale tokens, and one retry on transient network drops.
 */
export async function apiUploadWithProgress<TResponse>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<TResponse> {
  const url = `${APP_CONFIG.apiBaseUrl}${path}`;
  const token = await authService.getIdToken(false);
  if (!token) {
    throw new ApiClientError(
      'Authentication required. Please sign in before uploading documents.',
      401,
      'AUTH_REQUIRED'
    );
  }

  try {
    return await sendAuthenticatedXhrUpload<TResponse>(
      url,
      formData,
      token,
      onProgress
    );
  } catch (error) {
    if (error instanceof ApiClientError) {
      if (error.statusCode === 401) {
        const refreshedToken = await authService.getIdToken(true);
        if (refreshedToken) {
          return sendAuthenticatedXhrUpload<TResponse>(
            url,
            formData,
            refreshedToken,
            onProgress
          );
        }
      }

      // Retry once on transient connection reset / gateway error
      if (
        error.code === 'NETWORK_ERROR' ||
        RETRYABLE_HTTP_STATUSES.has(error.statusCode)
      ) {
        await sleep(450);
        const freshToken = (await authService.getIdToken(false)) ?? token;
        return sendAuthenticatedXhrUpload<TResponse>(
          url,
          formData,
          freshToken,
          onProgress
        );
      }
    }
    throw error;
  }
}
