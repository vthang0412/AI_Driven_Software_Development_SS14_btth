import {test, after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer as createNetServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';

const rootDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
const tempDir = mkdtempSync(join(tmpdir(), 'laundry-express-test-'));
const runningServers = new Set();

after(async () => {
  for (const stop of [...runningServers]) {
    await stop();
  }
  rmSync(tempDir, {recursive: true, force: true});
});

function day(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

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

async function startServer(dbFileName) {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['server.js'], {
    cwd: rootDir,
    env: {...process.env, PORT: String(port), DB_PATH: join(tempDir, dbFileName)},
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

  let exitedEarly = false;
  child.once('exit', () => { exitedEarly = true; });

  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (exitedEarly) {
      throw new Error(`Server exited early (DB: ${dbFileName}). stderr:\n${stderr}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/orders`);
      if (res.ok) {
        let stopped = false;
        const stop = async () => {
          if (stopped) return;
          stopped = true;
          runningServers.delete(stop);
          if (child.exitCode === null) {
            const exited = new Promise((r) => child.once('exit', r));
            child.kill();
            await exited;
          }
        };
        runningServers.add(stop);
        return {baseUrl, stop};
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  child.kill();
  throw new Error(`Server did not become ready within 10s. stderr:\n${stderr}`);
}

async function postOrder(baseUrl, overrides = {}) {
  const payload = {
    customer: 'Khách Gấp',
    phone: '0901234567',
    service: 'wash_dry',
    weight: 3,
    ...overrides,
  };
  const res = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {status: res.status, data: await res.json()};
}

async function postStatus(baseUrl, id, status) {
  const res = await fetch(`${baseUrl}/api/orders/${id}/status`, {
    method: 'POST',
    body: JSON.stringify({status}),
  });
  return {status: res.status, data: await res.json()};
}

test('Migration DB cũ giữ nguyên giá và ngày, express mặc định false, không seed thêm, chạy lại lần 2 an toàn', async () => {
  const dbFile = 'legacy-shop.db';
  const legacyPath = join(tempDir, dbFile);
  const seedRows = [
    ['Anh Cũ', '0901111222', 'wash', 3, 45000, 'delivered', '2026-12-20', '2026-12-22', '2026-12-22'],
    ['Chị Hạnh', '0901000444', 'wash_dry', 5, 100000, 'received', '2026-12-30', '2027-01-01', null],
    ['Bác Bình', '0901333444', 'wash_iron', 5, 150000, 'ready', '2026-12-28', '2026-12-30', null],
  ];

  const setupDb = new DatabaseSync(legacyPath);
  setupDb.exec(`CREATE TABLE orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
    status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT
  )`);
  const ins = setupDb.prepare('INSERT INTO orders (customer,phone,service,weight,total,status,received_date,pickup_date,delivered_date) VALUES (?,?,?,?,?,?,?,?,?)');
  for (const r of seedRows) ins.run(...r);
  setupDb.close();

  // First boot with new code on old schema DB
  const first = await startServer(dbFile);
  try {
    const res = await fetch(`${first.baseUrl}/api/orders`);
    const list = await res.json();
    assert.equal(list.length, seedRows.length, 'Không được chèn thêm seed lên DB đã có dữ liệu');
    for (const [customer, phone, service, weight, total, status, receivedDate, pickupDate, deliveredDate] of seedRows) {
      const found = list.find((o) => o.phone === phone);
      assert.ok(found, `Phải còn phiếu của ${customer}`);
      assert.equal(found.customer, customer);
      assert.equal(found.service, service);
      assert.equal(found.weight, weight);
      assert.equal(found.total, total, `Phiếu ${customer} phải giữ nguyên giá cũ`);
      assert.equal(found.status, status);
      assert.equal(found.receivedDate, receivedDate);
      assert.equal(found.pickupDate, pickupDate);
      assert.equal(found.deliveredDate, deliveredDate);
      assert.strictEqual(found.express, false, `Phiếu cũ của ${customer} không được coi là gấp`);
    }
  } finally {
    await first.stop();
  }

  // Verify schema in SQLite directly and restart a second time (idempotency)
  const checkDb = new DatabaseSync(legacyPath, {readOnly: true});
  const cols = checkDb.prepare('PRAGMA table_info(orders)').all().map((c) => c.name);
  checkDb.close();
  assert.ok(cols.includes('express'), 'Cột express phải được thêm vào schema DB cũ');

  const second = await startServer(dbFile);
  try {
    const list = await (await fetch(`${second.baseUrl}/api/orders`)).json();
    assert.equal(list.length, seedRows.length);
    assert.equal(list.find((o) => o.phone === '0901000444').total, 100000);
    assert.ok(list.every((o) => o.express === false));
  } finally {
    await second.stop();
  }
});

test('POST /api/orders bỏ trống express hoặc express=false: giá thường, hẹn 2 ngày, express boolean false', async () => {
  const srv = await startServer('normal-orders.db');
  try {
    const omitted = await postOrder(srv.baseUrl, {service: 'wash_dry', weight: 3});
    assert.equal(omitted.status, 201);
    assert.strictEqual(omitted.data.express, false);
    assert.equal(omitted.data.total, 60000);
    assert.equal(omitted.data.receivedDate, day(0));
    assert.equal(omitted.data.pickupDate, day(2));
    for (const key of ['id', 'customer', 'phone', 'service', 'weight', 'total', 'status', 'receivedDate', 'pickupDate', 'deliveredDate']) {
      assert.ok(key in omitted.data, `Thiếu trường cũ ${key}`);
    }

    const explicitFalse = await postOrder(srv.baseUrl, {service: 'wash_dry', weight: 5, express: false});
    assert.equal(explicitFalse.status, 201);
    assert.strictEqual(explicitFalse.data.express, false);
    assert.equal(explicitFalse.data.total, 90000);
    assert.equal(explicitFalse.data.pickupDate, day(2));

    const list = await (await fetch(`${srv.baseUrl}/api/orders`)).json();
    for (const item of list) {
      assert.strictEqual(typeof item.express, 'boolean', 'Mọi phiếu từ GET /api/orders đều có express boolean');
    }
  } finally {
    await srv.stop();
  }
});

test('POST /api/orders express=true: +30% sau khi giảm 10% từ 5kg, hẹn trả trong ngày', async () => {
  const srv = await startServer('express-orders.db');
  try {
    const ex3 = await postOrder(srv.baseUrl, {service: 'wash_dry', weight: 3, express: true});
    assert.equal(ex3.status, 201);
    assert.strictEqual(ex3.data.express, true);
    assert.equal(ex3.data.total, 78000);
    assert.equal(ex3.data.pickupDate, day(0));
    assert.equal(ex3.data.receivedDate, day(0));

    const ex5 = await postOrder(srv.baseUrl, {service: 'wash_dry', weight: 5, express: true});
    assert.equal(ex5.status, 201);
    assert.strictEqual(ex5.data.express, true);
    assert.equal(ex5.data.total, 117000);
    assert.equal(ex5.data.pickupDate, day(0));

    const exBelow5 = await postOrder(srv.baseUrl, {service: 'wash_dry', weight: 4.9, express: true});
    assert.equal(exBelow5.data.total, 127400); // 4.9*20000 = 98000, chua duoc giam 10%, +30% = 127400

    const exWash5 = await postOrder(srv.baseUrl, {service: 'wash', weight: 5, express: true});
    assert.equal(exWash5.data.total, 87750); // 5*15000 = 75000 -> giam 67500 -> gấp 87750

    const list = await (await fetch(`${srv.baseUrl}/api/orders`)).json();
    assert.strictEqual(list.find((o) => o.id === ex3.data.id).express, true);
    assert.strictEqual(list.find((o) => o.id === ex5.data.id).express, true);
  } finally {
    await srv.stop();
  }
});

test('Phiếu gấp giữ express qua các lần đổi trạng thái và cộng đúng tiền vào báo cáo ngày trả', async () => {
  const srv = await startServer('express-status.db');
  try {
    const beforeReport = await (await fetch(`${srv.baseUrl}/api/report`)).json();
    const created = await postOrder(srv.baseUrl, {service: 'wash_dry', weight: 5, express: true});
    assert.equal(created.data.total, 117000);
    const id = created.data.id;

    for (const nextStatus of ['washing', 'ready', 'delivered']) {
      const moved = await postStatus(srv.baseUrl, id, nextStatus);
      assert.equal(moved.status, 200);
      assert.equal(moved.data.status, nextStatus);
      assert.strictEqual(moved.data.express, true);
      assert.equal(moved.data.total, 117000);
    }

    const afterReport = await (await fetch(`${srv.baseUrl}/api/report`)).json();
    assert.equal(afterReport.count, beforeReport.count + 1);
    assert.equal(afterReport.revenue, beforeReport.revenue + 117000);
  } finally {
    await srv.stop();
  }
});

test('Hàm giá dùng chung calculateOrderTotal trong src/pricing.js khớp 100% số tiền server lưu', async () => {
  const {calculateOrderTotal} = await import('../src/pricing.js');
  const srv = await startServer('pricing-parity.db');
  try {
    for (const service of ['wash', 'wash_dry', 'wash_iron']) {
      for (const weight of [1.5, 3, 4.9, 5, 5.5, 7.3]) {
        for (const express of [false, true]) {
          const created = await postOrder(srv.baseUrl, {service, weight, express});
          assert.equal(created.status, 201);
          assert.equal(created.data.total, calculateOrderTotal(service, weight, express),
            `Lệch giữa hàm tạm tính và giá lưu cho ${service} ${weight}kg express=${express}`);
        }
      }
    }
  } finally {
    await srv.stop();
  }
});

// Các test dưới đây bổ sung sau bước review độc lập (chỉ thêm mới, không sửa các test trên)

test('Sau review: POST bỏ trống express trên DB cũ vừa được migrate vẫn là phiếu thường, phiếu cũ nguyên giá', async () => {
  const dbFile = 'legacy-migrated-then-post.db';
  const dbPath = join(tempDir, dbFile);
  const setupDb = new DatabaseSync(dbPath);
  setupDb.exec(`CREATE TABLE orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
    status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT
  )`);
  setupDb.prepare('INSERT INTO orders (customer,phone,service,weight,total,status,received_date,pickup_date,delivered_date) VALUES (?,?,?,?,?,?,?,?,?)')
    .run('Cô Hồng', '0901444555', 'wash', 3, 45000, 'washing', '2026-12-29', '2026-12-31', null);
  setupDb.close();

  const srv = await startServer(dbFile);
  try {
    const created = await postOrder(srv.baseUrl, {service: 'wash_dry', weight: 5});
    assert.equal(created.status, 201);
    assert.strictEqual(created.data.express, false);
    assert.equal(created.data.total, 90000);
    assert.equal(created.data.pickupDate, day(2));

    const list = await (await fetch(`${srv.baseUrl}/api/orders`)).json();
    const oldRow = list.find((o) => o.phone === '0901444555');
    assert.equal(oldRow.total, 45000);
    assert.equal(oldRow.status, 'washing');
    assert.equal(oldRow.pickupDate, '2026-12-31');
    assert.strictEqual(oldRow.express, false);
  } finally {
    await srv.stop();
  }
});

test('Sau review: khoá hợp đồng express chỉ bật khi là boolean true (chuỗi "true", số 1, null không bật gấp)', async () => {
  const srv = await startServer('non-boolean-express.db');
  try {
    for (const value of ['true', 'false', 1, 0, null]) {
      const created = await postOrder(srv.baseUrl, {service: 'wash_dry', weight: 3, express: value});
      assert.equal(created.status, 201);
      assert.strictEqual(created.data.express, false, `Giá trị ${JSON.stringify(value)} không được bật gấp`);
      assert.equal(created.data.total, 60000);
      assert.equal(created.data.pickupDate, day(2));
    }
  } finally {
    await srv.stop();
  }
});
