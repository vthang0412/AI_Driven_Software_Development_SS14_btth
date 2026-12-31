import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer as createNetServer} from 'node:net';

const rootDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
let serverProcess;
let baseUrl;
let tempDir;

async function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const srv = createNetServer();
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolvePort(port));
    });
    srv.on('error', reject);
  });
}

before(async () => {
  tempDir = mkdtempSync(join(tmpdir(), 'laundry-discount-test-'));
  const port = await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;
  serverProcess = spawn(process.execPath, ['server.js'], {
    cwd: rootDir,
    env: {...process.env, PORT: String(port), DB_PATH: join(tempDir, 'test.db')},
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/orders`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server did not start within 10s');
});

after(async () => {
  if (serverProcess) {
    const exited = new Promise((r) => serverProcess.once('exit', r));
    serverProcess.kill();
    await exited;
  }
  if (tempDir) rmSync(tempDir, {recursive: true, force: true});
});

async function createOrder(overrides = {}) {
  const payload = {
    customer: 'Chị Hạnh',
    phone: '0901000444',
    service: 'wash_dry',
    weight: 5,
    ...overrides,
  };
  const res = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  return {status: res.status, data};
}

test('Bug #7: 5 kg wash_dry must get 10% discount (90,000 not 100,000)', async () => {
  const {status, data} = await createOrder({service: 'wash_dry', weight: 5});
  assert.equal(status, 201);
  assert.equal(data.total, 90000);
});

test('Discount applies from exactly 5 kg for every service', async () => {
  const wash = await createOrder({service: 'wash', weight: 5});
  const washDry = await createOrder({service: 'wash_dry', weight: 5});
  const washIron = await createOrder({service: 'wash_iron', weight: 5});

  assert.equal(wash.data.total, 67500); // 5 * 15000 * 0.9
  assert.equal(washDry.data.total, 90000); // 5 * 20000 * 0.9
  assert.equal(washIron.data.total, 135000); // 5 * 30000 * 0.9
});

test('Below 5 kg (4.9 kg) has no discount, above 5 kg (6 kg) still has 10% off', async () => {
  const below = await createOrder({service: 'wash_dry', weight: 4.9});
  const above = await createOrder({service: 'wash_dry', weight: 6});

  assert.equal(below.data.total, 98000); // 4.9 * 20000
  assert.equal(above.data.total, 108000); // 6 * 20000 * 0.9
});
