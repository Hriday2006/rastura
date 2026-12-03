let accessTokenMemory = null;
let refreshPromise = null;

export function setAccessToken(token) {
  accessTokenMemory = token;
}

export function getAccessToken() {
  return accessTokenMemory;
}

async function tryRefresh() {
  if (!refreshPromise) {
    refreshPromise = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
      .then(async (res) => {
        if (!res.ok) {
          accessTokenMemory = null;
          return null;
        }
        const data = await res.json();
        accessTokenMemory = data.accessToken;
        return data;
      })
      .catch(() => {
        accessTokenMemory = null;
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiFetch(path, options = {}, _retried = false) {
  const headers = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  if (accessTokenMemory) {
    headers.Authorization = `Bearer ${accessTokenMemory}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
    body:
      options.body !== undefined && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body,
  });

  if (res.status === 401 && !_retried && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/refresh')) {
    const refreshed = await tryRefresh();
    if (refreshed?.accessToken) {
      return apiFetch(path, options, true);
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.details = data.details;
    throw err;
  }
  return data;
}

export { tryRefresh };

