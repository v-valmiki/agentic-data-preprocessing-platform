const apiBase = "/api/control/api/v1";

export type AuthenticatedUser = {
  id: string;
  provider: "openrouter";
  default_model: string;
};

type AuthStatus = {
  authenticated: boolean;
  user: AuthenticatedUser | null;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...init?.headers,
    },
  });
  if (!response.ok) {
    throw new Error(`API request failed (${response.status})`);
  }
  return response.status === 204 ? (undefined as T) : (response.json() as Promise<T>);
}

export async function beginOpenRouterAuth(nextPath: string): Promise<string> {
  const query = new URLSearchParams({ next_path: nextPath });
  const response = await request<{ authorization_url: string }>(`/auth/openrouter?${query}`);
  return response.authorization_url;
}

export async function getSession(): Promise<AuthStatus> {
  const status = await request<AuthStatus>("/auth/session", { cache: "no-store" });
  if (!status.authenticated || !status.user) {
    throw new Error("No active session");
  }
  return status;
}

export async function logout(): Promise<void> {
  await request<void>("/auth/session", { method: "DELETE" });
}

export type Dataset = {
  id: string;
  display_name: string;
  source_format: string;
  byte_size: number;
  status: string;
  row_count: number | null;
  column_count: number | null;
  created_at: string;
};

type UploadTicket = {
  dataset: Dataset;
  upload_url: string;
  upload_headers: Record<string, string>;
};

export async function uploadDataset(file: File): Promise<Dataset> {
  const ticket = await request<UploadTicket>("/datasets/uploads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      filename: file.name,
      content_type: file.type || "application/octet-stream",
      byte_size: file.size,
    }),
  });
  const upload = await fetch(ticket.upload_url, {
    method: "PUT",
    headers: ticket.upload_headers,
    body: file,
  });
  if (!upload.ok) {
    throw new Error(`Direct upload failed (${upload.status})`);
  }
  const completed = await request<{ dataset: Dataset }>(`/datasets/${ticket.dataset.id}/upload-complete`, {
    method: "POST",
  });
  return completed.dataset;
}

export type ClarificationQuestion = {
  id: string;
  question: string;
  options: string[];
};

export type PlanProposal = {
  kind: "plan" | "clarification";
  summary: string | null;
  plan: Record<string, unknown> | null;
  questions: ClarificationQuestion[];
};

export async function proposePlan(datasetId: string, instruction: string): Promise<PlanProposal> {
  return request<PlanProposal>(`/datasets/${datasetId}/plans/propose`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ instruction }),
  });
}
