import test from 'node:test';
import assert from 'node:assert/strict';

import { createAppServer } from '../server.mjs';

async function startTestServer(options = {}) {
  const server = createAppServer(options);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

test('server serves static files, manifest, and blocks path traversal', async () => {
  const srv = await startTestServer();
  try {
    const home = await fetch(`${srv.baseUrl}/`);
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-type') || '', /text\/html/);
    const html = await home.text();
    assert.match(html, /Haven — Personal Safety Companion/);

    const manifest = await fetch(`${srv.baseUrl}/manifest.webmanifest`);
    assert.equal(manifest.status, 200);
    assert.match(manifest.headers.get('content-type') || '', /manifest\+json/);

    const traversal = await fetch(`${srv.baseUrl}/..%2Fpackage.json`);
    assert.equal(traversal.status, 403);
  } finally {
    await srv.close();
  }
});

test('capabilities and relay endpoints behave honestly with and without webhook', async () => {
  const unconfigured = await startTestServer({ webhookUrl: '' });
  try {
    const cap = await (await fetch(`${unconfigured.baseUrl}/api/capabilities`)).json();
    assert.deepEqual(cap, { webhookConfigured: false });

    const relay = await fetch(`${unconfigured.baseUrl}/api/sos-relay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipients: [{ name: 'Maya', phone: '+15551234567' }], message: 'Test' })
    });
    assert.equal(relay.status, 503);
    const body = await relay.json();
    assert.equal(body.delivered, false);
  } finally {
    await unconfigured.close();
  }

  let capturedAuth = null;
  const configured = await startTestServer({
    webhookUrl: 'https://relay.example.invalid/hook',
    webhookToken: 'secret-token-test',
    fetchImpl: async (_url, init) => {
      capturedAuth = init.headers.Authorization;
      return new Response('ok', { status: 200 });
    }
  });
  try {
    const cap = await (await fetch(`${configured.baseUrl}/api/capabilities`)).json();
    assert.deepEqual(cap, { webhookConfigured: true });

    const relay = await fetch(`${configured.baseUrl}/api/sos-relay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipients: [{ name: 'Maya', phone: '+15551234567' }], message: 'Test' })
    });
    assert.equal(relay.status, 200);
    assert.deepEqual(await relay.json(), { delivered: true });
    assert.equal(capturedAuth, 'Bearer secret-token-test');
  } finally {
    await configured.close();
  }
});
