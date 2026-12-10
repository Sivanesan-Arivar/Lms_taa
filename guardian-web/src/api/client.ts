import { apiErrorSchema, type ApiErrorBody } from '../contracts';

const API_BASE = `${(import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '')}/api/v1`;

/** A failed API call. `status` is 0 when the API could not be reached at all. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The server's message, followed by what is wrong with each field when it says. */
function errorMessage(body: ApiErrorBody): string {
  const details = body.error.details ?? [];
  if (details.length === 0) return body.error.message;
  return details.map((detail) => detail.message).join('. ');
}

interface Parser<T> {
  parse(input: unknown): T;
}

interface RequestOptions {
  signal?: AbortSignal;
  /** Non-2xx statuses whose body should still be parsed with the schema. */
  alsoAccept?: number[];
}

/*
 * The CSRF token arrives with the session (sign-in and GET /auth/me) and is kept in memory
 * only. The session itself is an HttpOnly cookie that this code can never read; nothing
 * about authentication is written to localStorage or sessionStorage.
 */
let csrfToken: string | null = null;
export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

async function send<T>(
  method: string,
  path: string,
  schema: Parser<T> | null,
  body: unknown,
  { signal, alsoAccept = [] }: RequestOptions,
): Promise<T> {
  const file = body instanceof File ? body : null;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (file) {
    // An upload sends the file itself as the body; its name travels in a header.
    headers['Content-Type'] = file.type || 'application/octet-stream';
    headers['X-File-Name'] = encodeURIComponent(file.name);
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers,
      body: file ?? (body === undefined ? undefined : JSON.stringify(body)),
      signal,
    });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new ApiError(0, 'NETWORK_ERROR', 'The server could not be reached. Check your connection and try again.');
  }

  const payload: unknown = response.status === 204 ? null : await response.json().catch(() => null);

  if (!response.ok && !alsoAccept.includes(response.status)) {
    const parsed = apiErrorSchema.safeParse(payload);
    throw new ApiError(
      response.status,
      parsed.success ? parsed.data.error.code : 'UNKNOWN_ERROR',
      parsed.success ? errorMessage(parsed.data) : `Request failed with status ${response.status}`,
    );
  }

  return schema ? schema.parse(payload) : (undefined as T);
}

/**
 * Typed GET against the shared API. The response is validated against a schema from
 * src/contracts, so a contract change shows up as an error here, not as a broken screen.
 */
export function apiGet<T>(path: string, schema: Parser<T>, options: RequestOptions = {}): Promise<T> {
  return send('GET', path, schema, undefined, options);
}

/** POST, PUT, PATCH or DELETE. Pass `null` as the schema when the response has no body to read. */
export function apiSend<T = void>(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body: unknown,
  schema: Parser<T> | null = null,
  options: RequestOptions = {},
): Promise<T> {
  return send(method, path, schema, body, options);
}

/**
 * Uploads one file as the request body. The API checks its type and size.
 * With `onProgress` the upload reports how far it is (0 to 1), which fetch cannot do, so
 * that case goes through XMLHttpRequest with the same headers, cookie and error handling.
 */
export function apiUpload<T>(
  path: string,
  file: File,
  schema: Parser<T>,
  onProgress?: (fraction: number) => void,
): Promise<T> {
  if (!onProgress) return send('POST', path, schema, file, {});

  return new Promise<T>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `${API_BASE}${path}`);
    request.withCredentials = true;
    request.setRequestHeader('Accept', 'application/json');
    request.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    request.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    if (csrfToken) request.setRequestHeader('X-CSRF-Token', csrfToken);

    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    request.onerror = () =>
      reject(new ApiError(0, 'NETWORK_ERROR', 'The server could not be reached. Check your connection and try again.'));
    request.onload = () => {
      let payload: unknown = null;
      try {
        payload = JSON.parse(request.responseText);
      } catch {
        // Not JSON: handled as an unknown error below, or rejected by the schema.
      }
      if (request.status < 200 || request.status >= 300) {
        const parsed = apiErrorSchema.safeParse(payload);
        reject(
          new ApiError(
            request.status,
            parsed.success ? parsed.data.error.code : 'UNKNOWN_ERROR',
            parsed.success ? errorMessage(parsed.data) : `Request failed with status ${request.status}`,
          ),
        );
        return;
      }
      try {
        resolve(schema.parse(payload));
      } catch (cause) {
        reject(cause);
      }
    };
    request.send(file);
  });
}

/**
 * Address of an uploaded file, for a link, an image or a player. The browser sends the
 * portal's session cookie with the request and the API decides whether to serve it.
 */
export const fileUrl = (fileId: string): string => `${API_BASE}/files/${fileId}`;

/** Address of any other API path that serves a file, such as a handed-in assignment. */
export const apiUrl = (path: string): string => `${API_BASE}${path}`;
