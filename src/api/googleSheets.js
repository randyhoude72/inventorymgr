export const AUTH_UNAUTHORIZED_EVENT = 'inventory:auth-unauthorized';

export function quoteSheetTabName(tabName) {
  return `'${tabName.replace(/'/g, "''")}'`;
}

export async function fetchWithAccessToken(url, options = {}, accessToken) {
  if (!accessToken) {
    throw new Error('A Google access token is required to make this request.');
  }

  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (response.status === 401) {
    window.dispatchEvent(
      new CustomEvent(AUTH_UNAUTHORIZED_EVENT, {
        detail: { token: accessToken },
      }),
    );
  }

  return response;
}
