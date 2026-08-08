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
