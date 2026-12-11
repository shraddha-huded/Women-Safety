export const MAX_RELAY_BODY_BYTES = 32768;

export interface RelayConfig {
  webhookUrl: string;
  webhookToken: string;
  fetchImpl: typeof fetch;
}

export function getRelayConfig(overrides: Partial<RelayConfig> = {}): RelayConfig {
  return {
    webhookUrl: overrides.webhookUrl ?? process.env.ALERT_WEBHOOK_URL ?? '',
    webhookToken: overrides.webhookToken ?? process.env.ALERT_WEBHOOK_TOKEN ?? '',
    fetchImpl: overrides.fetchImpl ?? globalThis.fetch
  };
}

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });
}

interface RelayRecipient {
  name: string;
  phone: string;
}

function isValidRecipient(value: unknown): value is RelayRecipient {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.name === 'string' &&
    r.name.length <= 60 &&
    typeof r.phone === 'string' &&
    /^[+\d\s().-]{7,25}$/.test(r.phone)
  );
}

export function capabilitiesResponse(config: RelayConfig = getRelayConfig()): Response {
  return json(200, { webhookConfigured: Boolean(config.webhookUrl) });
}

export function healthResponse(config: RelayConfig = getRelayConfig()): Response {
  return json(200, { ok: true, webhookConfigured: Boolean(config.webhookUrl) });
}

export async function handleRelayRequest(request: Request, config: RelayConfig = getRelayConfig()): Promise<Response> {
  if (!config.webhookUrl) {
    return json(503, { delivered: false, error: 'No ALERT_WEBHOOK_URL is configured on this server.' });
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_RELAY_BODY_BYTES) {
    return json(413, { delivered: false, error: 'Request body too large' });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    body = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return json(400, { delivered: false, error: 'Invalid JSON payload' });
  }

  const { recipients, message } = body;
  if (
    !Array.isArray(recipients) ||
    recipients.length === 0 ||
    recipients.length > 20 ||
    !recipients.every(isValidRecipient) ||
    typeof message !== 'string' ||
    message.length > 2000
  ) {
    return json(400, { delivered: false, error: 'Relay request requires non-empty recipients and message.' });
  }

  // Forward only an allowlisted payload shape to the upstream webhook
  const forwarded = {
    triggeredBy: typeof body.triggeredBy === 'string' ? body.triggeredBy.slice(0, 20) : 'manual',
    createdAt: typeof body.createdAt === 'number' ? body.createdAt : Date.now(),
    message,
    mapUrl: typeof body.mapUrl === 'string' ? body.mapUrl.slice(0, 300) : null,
    coords: typeof body.coords === 'object' ? body.coords : null,
    recipients: recipients.map((r) => ({ name: r.name, phone: r.phone }))
  };

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.webhookToken) {
    headers.Authorization = `Bearer ${config.webhookToken}`;
  }

  try {
    const upstream = await config.fetchImpl(config.webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(forwarded)
    });
    if (!upstream.ok) {
      return json(502, { delivered: false, error: `Upstream relay returned HTTP ${upstream.status}.` });
    }
    return json(200, { delivered: true });
  } catch {
    return json(502, { delivered: false, error: 'Unable to forward SOS relay payload.' });
  }
}
