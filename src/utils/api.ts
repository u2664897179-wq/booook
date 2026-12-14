import { AdventureSave } from '../types/game';

export async function safeFetchJson<T>(
  url: string,
  options: RequestInit = {},
  timeoutMs = 60000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed: Record<string, unknown> = {};
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        if (!response.ok) {
          throw new Error(
            `The service returned an unexpected response (status ${response.status}). Please try again.`
          );
        }
        throw new Error('The response could not be read cleanly. Please try again.');
      }
    }

    if (!response.ok) {
      const msg =
        typeof parsed.error === 'string' && parsed.error.trim()
          ? parsed.error
          : `Request could not be completed (status ${response.status}).`;
      throw new Error(msg);
    }

    return parsed as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('The request took too long to respond. Please try again.');
    }
    if (err instanceof TypeError) {
      throw new Error('Could not reach the server. Please check your connection and try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export function buildCompactAdventurePayload(adventure: AdventureSave): AdventureSave {
  return {
    ...adventure,
    bookSnapshot: {
      ...adventure.bookSnapshot,
      userChapters: undefined,
    },
    entries: adventure.entries.slice(-16),
    chapters: adventure.chapters.slice(-8),
    importantDecisions: adventure.importantDecisions.slice(-12),
  };
}
