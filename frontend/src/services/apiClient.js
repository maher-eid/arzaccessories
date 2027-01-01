import i18n from '../translations/i18n';
import { API_BASE_URL } from '../utils/apiBase';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

let csrfToken = null;
let csrfTokenRequest = null;

export class ApiError extends Error {
  constructor(message, { status = 500, code = 'API_ERROR', details = null, requestId = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

function isAdminEndpoint(endpoint) {
  if (endpoint.startsWith('http')) {
    return endpoint.startsWith(`${API_BASE_URL}/admin/`);
  }

  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return normalizedEndpoint === '/admin' || normalizedEndpoint.startsWith('/admin/');
}

function clearCsrfToken() {
  csrfToken = null;
  csrfTokenRequest = null;
}

async function getCsrfToken(signal) {
  if (csrfToken) {
    return csrfToken;
  }
  if (csrfTokenRequest) {
    return csrfTokenRequest;
  }

  csrfTokenRequest = fetch(`${API_BASE_URL}/admin/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Accept-Language': i18n.language || 'en',
    },
    signal,
  })
    .then(async (response) => {
      const contentType = response.headers.get('content-type') || '';
      const payload = contentType.includes('application/json') ? await response.json() : null;

      if (!response.ok) {
        throw new ApiError(payload?.error?.message || `Request failed with status ${response.status}`, {
          status: response.status,
          code: payload?.error?.code || 'HTTP_ERROR',
          details: payload?.error?.details || null,
          requestId: payload?.error?.requestId || response.headers.get('x-request-id'),
        });
      }

      if (typeof payload?.data?.csrfToken !== 'string' || !payload.data.csrfToken) {
        throw new ApiError('The API returned an invalid CSRF token response', {
          code: 'INVALID_CSRF_RESPONSE',
        });
      }

      csrfToken = payload.data.csrfToken;
      return csrfToken;
    })
    .finally(() => {
      csrfTokenRequest = null;
    });

  return csrfTokenRequest;
}

async function request(endpoint, { method = 'GET', body = null, headers = {}, timeoutMs = 15000, signal } = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  if (signal) {
    signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  const normalizedMethod = method.toUpperCase();
  const needsCsrf = UNSAFE_METHODS.has(normalizedMethod) && isAdminEndpoint(endpoint);
  const isFormData = body instanceof FormData;
  const url = endpoint.startsWith('http')
    ? endpoint
    : `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  try {
    const requestHeaders = {
      'Accept-Language': i18n.language || 'en',
      ...(!isFormData && body !== null ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    };
    let activeCsrfToken = needsCsrf ? await getCsrfToken(controller.signal) : null;

    const sendRequest = async () => {
      const response = await fetch(url, {
        method: normalizedMethod,
        credentials: 'include',
        headers: {
          ...requestHeaders,
          ...(activeCsrfToken ? { 'X-CSRF-Token': activeCsrfToken } : {}),
        },
        body: body === null ? undefined : isFormData ? body : JSON.stringify(body),
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') || '';
      const payload = contentType.includes('application/json') ? await response.json() : null;
      return { response, payload };
    };

    let { response, payload } = await sendRequest();

    if (
      needsCsrf &&
      response.status === 403 &&
      ['CSRF_TOKEN_MISSING', 'CSRF_TOKEN_INVALID'].includes(payload?.error?.code)
    ) {
      clearCsrfToken();
      activeCsrfToken = await getCsrfToken(controller.signal);
      ({ response, payload } = await sendRequest());
    }

    if (!response.ok) {
      throw new ApiError(payload?.error?.message || `Request failed with status ${response.status}`, {
        status: response.status,
        code: payload?.error?.code || 'HTTP_ERROR',
        details: payload?.error?.details || null,
      });
    }

    if (
      needsCsrf &&
      ['/admin/auth/login', '/admin/auth/logout', '/admin/auth/refresh'].includes(endpoint)
    ) {
      clearCsrfToken();
    }

    return payload;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error?.name === 'AbortError') {
      throw new ApiError('Request timed out', { status: 408, code: 'REQUEST_TIMEOUT' });
    }
    throw new ApiError('Unable to reach the API server', { status: 0, code: 'NETWORK_ERROR' });
  } finally {
    clearTimeout(timeoutId);
  }
}

export const apiClient = {
  get: (endpoint, options) => request(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options) => request(endpoint, { ...options, method: 'POST', body }),
  put: (endpoint, body, options) => request(endpoint, { ...options, method: 'PUT', body }),
  patch: (endpoint, body, options) => request(endpoint, { ...options, method: 'PATCH', body }),
  delete: (endpoint, options) => request(endpoint, { ...options, method: 'DELETE' }),
};
