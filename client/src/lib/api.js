/** Every server call goes through here. */
export async function api(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch('/api' + path, {
      method,
      headers: { 'content-type': 'application/json', 'x-pos': '1' },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('No connection to the server');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const isSignInCall = path.startsWith('/auth/') || path.startsWith('/vendor/');
    if (response.status === 401 && !isSignInCall) window.dispatchEvent(new Event('signed-out'));
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

export const post = (path, body) => api(path, { method: 'POST', body });
export const put = (path, body) => api(path, { method: 'PUT', body });
export const patch = (path, body) => api(path, { method: 'PATCH', body });
export const remove = (path) => api(path, { method: 'DELETE' });
