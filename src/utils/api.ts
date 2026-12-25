import { AuditLog, CitizenGrievance, VoteRecord } from '../types/election';

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';
const API_BASE = RAW_BASE.replace(/\/+$/, '');
const DEFAULT_TIMEOUT_MS = 3500;

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<{ ok: true; data: T } | { ok: false; status: number; detail?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      let detail: string | undefined;
      try {
        const errBody = (await res.json()) as { detail?: string };
        detail = errBody?.detail;
      } catch {
        // ignore non-JSON error bodies
      }
      return { ok: false, status: res.status, detail };
    }
    const data = (await res.json()) as T;
    return { ok: true, data };
  } catch {
    // Network unreachable (e.g., frontend-only preview sandbox without FastAPI running)
    return { ok: false, status: 0 };
  } finally {
    clearTimeout(timer);
  }
}

export const evoteApi = {
  async checkHealth(): Promise<boolean> {
    const res = await requestJson<{ status: string }>('/api/v1/health', { method: 'GET' }, 1800);
    return res.ok && res.data.status === 'ok';
  },

  async listGrievances(): Promise<CitizenGrievance[] | null> {
    const res = await requestJson<CitizenGrievance[]>('/api/v1/grievances', { method: 'GET' });
    return res.ok && Array.isArray(res.data) ? res.data : null;
  },

  async submitGrievance(payload: {
    reporter_name: string;
    epic_number: string;
    constituency_id: string;
    booth_name: string;
    category: string;
    description: string;
  }): Promise<{ ok: true; trackingId: string; id: string } | { ok: false; status: number; detail?: string }> {
    const res = await requestJson<{ trackingId: string; id: string }>('/api/v1/grievances', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) return res;
    return { ok: true, trackingId: res.data.trackingId, id: res.data.id };
  },

  async resolveGrievance(trackingId: string, officerRemark: string) {
    return requestJson<{ status: string; trackingId: string; remark: string }>(
      `/api/v1/grievances/${encodeURIComponent(trackingId)}/resolve`,
      {
        method: 'PATCH',
        body: JSON.stringify({ officer_remark: officerRemark }),
      }
    );
  },

  async listAuditLogs(): Promise<AuditLog[] | null> {
    const res = await requestJson<AuditLog[]>('/api/v1/audit-logs', { method: 'GET' });
    return res.ok && Array.isArray(res.data) ? res.data : null;
  },

  async listPublicBallots(): Promise<VoteRecord[] | null> {
    const res = await requestJson<Array<Omit<VoteRecord, 'candidateId'>>>(
      '/api/v1/ballots/public',
      { method: 'GET' }
    );
    if (!res.ok || !Array.isArray(res.data)) return null;
    // Public receipts intentionally omit candidateId to preserve secret ballot
    return res.data.map((r) => ({ ...r, candidateId: '' }));
  },

  async registerForm6(payload: {
    full_name: string;
    father_name: string;
    dob: string;
    age: number;
    gender: 'Male' | 'Female' | 'Other';
    state: string;
    constituency_id: string;
    constituency_name: string;
    constituency_code: string;
    epic_prefix: string;
    aadhaar_last4: string;
    aadhaar_hash: string;
    pan_masked: string;
    mobile_number: string;
    polling_station: string;
  }) {
    return requestJson<{
      status: string;
      id: string;
      epic_number: string;
      full_name: string;
      constituency_id: string;
      polling_station: string;
      phone: string;
    }>('/api/v1/voters/register-form6', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async castBallot(payload: {
    epic_number: string;
    constituency_id: string;
    constituency_name: string;
    constituency_code: string;
    candidate_id: string;
    candidate_name: string;
    booth_id: string;
  }) {
    return requestJson<{
      receipt_id: string;
      timestamp: string;
      constituency_id: string;
      vote_hash: string;
      vvpat_slip_number: string;
      block_height: number;
      merkle_root: string;
      verification_status: string;
    }>('/api/v1/ballot/cast', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async resetDemo() {
    return requestJson<{ status: string }>('/api/v1/admin/reset-demo', {
      method: 'POST',
    });
  },
};
