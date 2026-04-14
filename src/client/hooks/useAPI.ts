import { useState, useCallback } from 'react';

const API_BASE = '/api';

export function useAPI() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const request = useCallback(async (path: string, options?: RequestInit) => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}${path}`, {
        headers: {
          'Content-Type': 'application/json',
          ...options?.headers,
        },
        ...options,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const get = useCallback((path: string) => request(path), [request]);
  const post = useCallback((path: string, body: any) =>
    request(path, { method: 'POST', body: JSON.stringify(body) }), [request]);
  const del = useCallback((path: string) =>
    request(path, { method: 'DELETE' }), [request]);

  return { loading, error, get, post, del };
}
