import { photoChange } from './product-photos.mjs';
import { tables, fail, emptyState } from './model.mjs';
import { walletOrderChanges } from './members.mjs';
import { freshInventory, extraInventory, meatInventory, weeklyInventory, preparedInventory } from './seed-catalog.mjs';
import { fulfillmentWarehouse } from './storefront.mjs';
import { sampleState } from './seed.mjs';
import { command } from './business.mjs';
const select = (db, sql, ...args) => db.prepare(sql).bind(...args);
const rows = (r) => r.results ?? [];
function upserts(db, table, records) {
  if (!records.length) return [];
  const keys = Object.keys(records[0]);
  const size = Math.floor(90 / keys.length),
    out = [];
  for (let i = 0; i < records.length; i += size) {
    const batch = records.slice(i, i + size);
    const groups = batch.map(() => '(' + keys.map(() => '?').join(',') + ')').join(',');
    const sql =
      'INSERT INTO ' +
      table +
      ' (' +
      keys.join(',') +
      ') VALUES ' +
      groups +
      ' ON CONFLICT(id) DO UPDATE SET ' +
      keys
        .filter((k) => k !== 'id')
        .map((k) => k + '=excluded.' + k)
        .join(',');
    out.push(select(db, sql, ...batch.flatMap((r) => keys.map((k) => r[k]))));
  }
  return out;
}
export async function initialize(db, withSamples = true) {
  await db.prepare(`INSERT INTO settings (id,title) VALUES (1,'Thực phẩm sạch')
    ON CONFLICT(id) DO UPDATE SET title=excluded.title
    WHERE settings.title IN ('Kho thực phẩm','Kho thực phẩm Vinh Đỗ','Mạch Kho')`).run();
  const meta = await db.prepare('SELECT seeded,version FROM settings WHERE id=1').first();
  if (meta.seeded >= 8) return;
  if (meta.seeded < 2) await initializeBase(db, withSamples, meta);
  if (meta.seeded < 3) await addFreshCatalog(db, withSamples, 3, freshInventory);
  if (meta.seeded < 4) await addFreshCatalog(db, withSamples, 4, extraInventory);
  if (meta.seeded < 5) await addFreshCatalog(db, withSamples, 5, meatInventory, 0);
  if (meta.seeded < 6) await addFreshCatalog(db, withSamples, 6, weeklyInventory, 0);
  if (meta.seeded < 7) await addFreshCatalog(db, withSamples, 7, preparedInventory, 0);
  const address = (await db.prepare('SELECT address FROM storeProfile WHERE id=1').first())?.address;
  const normalized = address?.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
  const upgrade = [];
  if (normalized === '66b nguyen sy sach' || normalized === '66b nguyen si sach') {
    upgrade.push(select(db, "UPDATE storeProfile SET address='' WHERE id=1 AND address=? AND (SELECT seeded FROM settings WHERE id=1)=7", address));
  }
  upgrade.push(db.prepare('UPDATE settings SET seeded=8 WHERE id=1 AND seeded=7'));
  await db.batch(upgrade);
}
async function initializeBase(db, withSamples, meta) {
  if (meta.seeded === 1) {
    const legacy = await db.prepare("SELECT id FROM products WHERE id='p1' AND sku='SO-A5'").first();
    const used = await db.prepare('SELECT id FROM operations LIMIT 1').first();
    if (!legacy || used) {
      const changes = [
        db.prepare(
          "UPDATE settings SET title='Thực phẩm sạch',seeded=2,version=version+1 WHERE id=1 AND seeded=1",
        ),
      ];
      if (legacy) {
        const foods = sampleState().products;
        changes.push(...upserts(db, 'products', foods));
        for (let i = 1; i <= 12; i++)
          changes.push(
            select(
              db,
              "UPDATE products SET active=0 WHERE id=? AND sku IN ('SO-A5','DEN-L01','BIN-02','KE-DT','BP-K68','BUT-GEL','TUI-CV','CH-M02','COC-S','TAI-A1','KE-BG','HOP-L')",
              'p' + i,
            ),
          );
      }
      await db.batch(changes);
      return;
    }
  }
  const seed = withSamples ? sampleState() : emptyState();
  if (!withSamples) seed.warehouses.push({ id: 'wh-main', name: 'Kho chính', address: '' });
  const ops = [
    db.prepare(
      'UPDATE settings SET version=CASE WHEN seeded<2 AND version=' +
        Number(meta.version) +
        " THEN version+1 ELSE NULL END, title='Thực phẩm sạch',seeded=2 WHERE id=1",
    ),
  ];
  if (meta.seeded === 1)
    for (const t of [
      'audit',
      'payments',
      'movements',
      'lines',
      'documents',
      'partners',
      'products',
      'warehouses',
    ])
      ops.push(db.prepare('DELETE FROM ' + t));
  for (const t of tables) ops.push(...upserts(db, t, seed[t]));
  try {
    await db.batch(ops);
  } catch (e) {
    if ((await db.prepare('SELECT seeded FROM settings WHERE id=1').first())?.seeded < 2) throw e;
  }
}
async function addFreshCatalog(db, withSamples, version, catalog, openingQty = 12) {
  const state = await loadState(db);
  const ops = [select(db,
    'UPDATE settings SET seeded=?, version=CASE WHEN version=? AND seeded=? THEN version+1 ELSE NULL END WHERE id=1',
    version, state.settings.version, version-1,
  )];
  if (version === 5) ops.push(db.prepare("DELETE FROM memberSessions WHERE member IN ('shop-owner-admin','configured-shop-admin')"));
  if (withSamples) {
    const added = [];
    for (const [sku, name, category, unit, cost, price, minimum, icon, color] of catalog) {
      if (state.products.some((product) => product.sku.toUpperCase() === sku)) continue;
      added.push({ id: crypto.randomUUID(), sku, name, category, unit, cost, price, minimum, icon, color, active: 1 });
    }
    state.products.push(...added);
    ops.push(...upserts(db, 'products', added));
    const warehouse = fulfillmentWarehouse(state);
    if (warehouse && added.length && openingQty > 0) {
      const { changes } = command(state, {
        action: 'document',
        kind: 'count',
        warehouse: warehouse.id,
        note: 'Tồn đầu kỳ cho thực phẩm mới',
        items: added.map((p) => ({ product: p.id, expected: 0, qty: openingQty })),
      }, { name: 'Thực phẩm sạch', role: 'admin' });
      for (const table of tables) ops.push(...upserts(db, table, [...changes[table].values()]));
    }
  }
  try {
    await db.batch(ops);
  } catch (error) {
    if ((await db.prepare('SELECT seeded FROM settings WHERE id=1').first())?.seeded < version) throw error;
  }
}
export async function loadState(db) {
  const result = await db.batch([
    db.prepare('SELECT title,version FROM settings WHERE id=1'),
    ...tables.map((t) => db.prepare(t === 'products'
      ? 'SELECT products.*, productPhotos.revision AS photoRevision FROM products LEFT JOIN productPhotos ON productPhotos.product=products.id'
      : 'SELECT * FROM ' + t)),
    db.prepare("SELECT orderId FROM memberOrders WHERE method='wallet'"),
  ]);
  return {
    settings: rows(result[0])[0],
    prepaidOrders: rows(result.at(-1)).map(row => row.orderId),
    ...Object.fromEntries(tables.map((t, i) => [t, rows(result[i + 1])])),
  };
}
export async function runCommand(db, input, actor) {
  const key = input.requestId;
  if (typeof key !== 'string' || !/^[a-zA-Z0-9-]{12,80}$/.test(key)) fail('Thiếu mã thao tác hợp lệ.');
  for (let attempt = 0; attempt < 4; attempt++) {
    const previous = async () => {
      const old = await select(db, 'SELECT actor,result FROM operations WHERE id=?', key).first();
      if (old && old.actor !== actor.id) fail('Mã thao tác đã được sử dụng.', 409);
      return old ? JSON.parse(old.result) : null;
    };
    const saved = await previous();
    if (saved) return saved;
    const state = await loadState(db);
    let update;
    try {
      update = command(state, input, actor);
    } catch (e) {
      const repeat = await previous();
      if (repeat) return repeat;
      throw e;
    }
    const { changes, result, removed } = update;
    const guard = select(
      db,
      'UPDATE settings SET version=CASE WHEN version=? THEN version+1 ELSE NULL END WHERE id=1',
      state.settings.version,
    );
    const ops = [
      guard,
      ...removed.map((id) => select(db, 'DELETE FROM lines WHERE id=?', id)),
      ...tables.flatMap((t) => upserts(db, t, [...changes[t].values()])),
      ...photoChange(db, input, result.id),
      ...walletOrderChanges(db, input, actor, state, result),
      select(
        db,
        'INSERT INTO operations (id,actor,result) VALUES (?,?,?)',
        key,
        actor.id,
        JSON.stringify(result),
      ),
    ];
    try {
      await db.batch(ops);
      return result;
    } catch (e) {
      if (String(e.message).includes('walletEntries.amount')) fail('Số dư ví không đủ để thanh toán đơn hàng.', 409);
      const newer = await db.prepare('SELECT version FROM settings WHERE id=1').first();
      if (newer.version === state.settings.version) throw e;
    }
  }
  fail('Có người vừa cập nhật dữ liệu. Vui lòng thử lại.', 409);
}
