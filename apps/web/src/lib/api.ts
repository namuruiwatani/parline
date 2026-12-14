import type {
  CurveHistoryResponse,
  CurvesResponse,
  FiscalResponse,
  FundingResponse,
  OverviewResponse,
  SyncReport
} from "../types/api";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.headers ?? {})
    }
  });

  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const payload = (await response.json()) as { error?: string };
      if (payload.error) message = payload.error;
    } catch {
      // Ignore parse failure on error body
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export const parlineApi = {
  getOverview: () => requestJson<OverviewResponse>("/api/overview"),
  getCurves: (params: { date?: string; compare?: string }) => {
    const query = new URLSearchParams();
    if (params.date) query.set("date", params.date);
    if (params.compare) query.set("compare", params.compare);
    const qs = query.toString();
    return requestJson<CurvesResponse>(`/api/curves${qs ? `?${qs}` : ""}`);
  },
  getCurveHistory: (days: number) =>
    requestJson<CurveHistoryResponse>(`/api/curves/history?days=${days}`),
  getFunding: (days: number) => requestJson<FundingResponse>(`/api/funding?days=${days}`),
  getFiscal: (days: number) => requestJson<FiscalResponse>(`/api/fiscal?days=${days}`),
  triggerSync: (syncToken?: string) =>
    requestJson<SyncReport>("/api/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(syncToken ? { Authorization: `Bearer ${syncToken}` } : {})
      },
      body: JSON.stringify({})
    })
};
