const BASE_URL = process.env.EXPO_PUBLIC_API_URL;

// Uploads get more time because photos can be large
const READ_TIMEOUT_MS = 6000;
const WRITE_TIMEOUT_MS = 30000;

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let token: string | null = null;
let onUnauthorized: () => void = () => {};

export function setSession(newToken: string | null, handler?: () => void) {
  token = newToken;
  if (handler) onUnauthorized = handler;
}

// fetch has no timeout of its own, so a stuck request would never finish
async function fetchWithTimeout(url: string, options: RequestInit, timeout: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const data = await response.json().catch(() => null);
    return { response, data };
  } finally {
    clearTimeout(timer);
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  // FormData sets its own content type
  if (typeof options.body === 'string') headers['Content-Type'] = 'application/json';

  const isRead = !options.method || options.method === 'GET';
  const url = `${BASE_URL}${path}`;
  const request = () =>
    fetchWithTimeout(
      url,
      { ...options, headers },
      isRead ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS
    );

  let result: Awaited<ReturnType<typeof request>>;
  try {
    // Only reads are retried, so a write is never sent twice
    result = isRead ? await request().catch(request) : await request();
  } catch {
    // Status 0 means the server could not be reached
    throw new ApiError(0, 'No connection. Check your network and try again.');
  }

  const { response, data } = result;

  if (!response.ok) {
    if (response.status === 401 && token) onUnauthorized();
    throw new ApiError(response.status, data?.message ?? 'Something went wrong');
  }

  return data as T;
}