// Промокоды: хранятся в Netlify Blobs одним документом «promos» — { КОД: { code, type, value, min, once, active, uses, createdAt } }.
//   type  'pct' — скидка в процентах (value = 10 → −10%), 'sum' — скидка суммой в сумах;
//   min   — заказ от этой суммы (0 — любой);
//   once  — один раз на клиента (кто использовал — отмечается в promoUse/<КОД>/<id клиента>).
// При первом обращении создаётся стартовый промокод TUDASUDA2027 (−10%, один раз на клиента) —
// его можно изменить, выключить или удалить в мини-аппе: Профиль → Промокоды.

export const SEED = { TUDASUDA2027: { code: 'TUDASUDA2027', type: 'pct', value: 10, min: 0, once: true, active: true, uses: 0 } };

export const normCode = (c) => String(c || '').toUpperCase().replace(/\s+/g, '').slice(0, 24);
export const validCode = (c) => /^[A-Z0-9_-]{3,24}$/.test(c);

export async function loadPromos(store) {
  const cur = await store.getWithMetadata('promos', { type: 'json' }).catch(() => null);
  if (cur && cur.data && typeof cur.data === 'object') return { map: cur.data, etag: cur.etag };
  const seeded = Object.fromEntries(Object.entries(SEED).map(([k, v]) => [k, { ...v, createdAt: Date.now() }]));
  const res = await store.setJSON('promos', seeded, { onlyIfNew: true }).catch(() => null);
  if (res && res.modified === false) return loadPromos(store); // кто-то успел создать раньше
  const again = await store.getWithMetadata('promos', { type: 'json' }).catch(() => null);
  return { map: again?.data || seeded, etag: again?.etag };
}

// Изменить документ с промокодами без потери чужих правок (до 4 попыток)
export async function updatePromos(store, fn) {
  for (let i = 0; i < 4; i++) {
    const { map, etag } = await loadPromos(store);
    const next = { ...map };
    const out = fn(next);
    if (out === false) return { ok: false, map };
    const res = await store.setJSON('promos', next, etag ? { onlyIfMatch: etag } : {});
    if (!res || res.modified !== false) return { ok: true, map: next };
  }
  throw new Error('promos: conflict');
}

// Публичный вид промокода для клиента
export const pub = (p) => ({ code: p.code, type: p.type, value: p.value, min: p.min || 0 });

// Скидка для суммы заказа (0 — промокод не подходит)
export function discountFor(p, sub) {
  if (!p || !p.active || !(p.value > 0) || sub < (p.min || 0)) return 0;
  return Math.min(sub, p.type === 'pct' ? Math.round((sub * p.value) / 100) : p.value);
}

export const usedKey = (code, uid) => `promoUse/${code}/${uid}`;
