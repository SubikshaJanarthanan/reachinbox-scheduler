const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function request(path: string, token: string | undefined, init?: RequestInit) {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      ...(init?.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ? JSON.stringify(body.error) : `Request failed (${res.status})`);
  }
  return res.json();
}

export function getScheduledEmails(token?: string) {
  return request("/api/emails/scheduled", token);
}

export function getSentEmails(token?: string) {
  return request("/api/emails/sent", token);
}

export function getSenders(token?: string) {
  return request("/api/senders", token);
}

export function scheduleEmails(token: string | undefined, formData: FormData) {
  return request("/api/schedule", token, { method: "POST", body: formData });
}
