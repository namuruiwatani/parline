export class UpstreamHttpError extends Error {
  readonly status: number;
  readonly url: string;

  constructor(url: string, status: number, message: string) {
    super(message);
    this.name = "UpstreamHttpError";
    this.status = status;
    this.url = url;
  }
}

export interface FetchOptions {
  readonly timeoutMs: number;
  readonly userAgent: string;
  readonly retries?: number;
}

export async function fetchTextWithRetry(url: string, options: FetchOptions): Promise<string> {
  const maxAttempts = (options.retries ?? 2) + 1;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs);

    try {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "User-Agent": options.userAgent,
          Accept: "application/json, text/csv;q=0.9, */*;q=0.8"
        },
        signal: controller.signal
      });

      if (!response.ok) {
        const retryable = response.status === 429 || response.status >= 500;
        const err = new UpstreamHttpError(
          url,
          response.status,
          `Upstream returned HTTP ${response.status} for ${url}`
        );
        if (!retryable || attempt === maxAttempts) {
          throw err;
        }
        lastError = err;
      } else {
        return await response.text();
      }
    } catch (error) {
      if (error instanceof UpstreamHttpError) {
        throw error;
      }
      lastError = error;
      if (attempt === maxAttempts) {
        throw error;
      }
    } finally {
      clearTimeout(timer);
    }

    await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
  }

  throw lastError instanceof Error ? lastError : new Error(`Failed fetching ${url}`);
}

export async function fetchJsonWithRetry<T>(url: string, options: FetchOptions): Promise<T> {
  const text = await fetchTextWithRetry(url, options);
  return JSON.parse(text) as T;
}
