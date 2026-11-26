// Промокоды. Адрес: /api/promo (POST).
//   action 'check'  — клиент вводит промокод в корзине: { code } → { ok, promo } или { ok:false, error:'bad'|'used' };
//   action 'list'   — список промокодов (только владелец, ADMIN_IDS);
//   action 'save'   — создать или изменить: { promo:{ code, type, value, min, once, active }, isNew };
//   action 'delete' — удалить: { code }.
// Окончательно скидку проверяет /api/order при отправке заказа.
import { getStore } from '@netlify/blobs';
import { json, verifyInitData, STORE_NAME, isAdmin } from '../lib/tg.mjs';
import { loadPromos, updatePromos, normCode, validCode, pub, usedKey } from '../lib/promo.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'method' });
  let body;
  try { body = await req.json(); } catch { return json(400, { ok: false, error: 'bad_json' }); }
  const user = verifyInitData(body?.initData, process.env.BOT_TOKEN);
  const store = getStore({ name: STORE_NAME, consistency: 'strong' });
  const action = body?.action;

  if (action === 'check') {
    const code = normCode(body.code);
    if (!validCode(code)) return json(200, { ok: false, error: 'bad' });
    const { map } = await loadPromos(store);
    const p = map[code];
    if (!p || !p.active) return json(200, { ok: false, error: 'bad' });
    if (p.once && user && (await store.get(usedKey(code, user.id)).catch(() => null))) return json(200, { ok: false, error: 'used' });
    return json(200, { ok: true, promo: pub(p) }, { 'Cache-Control': 'no-store' });
  }

  if (!isAdmin(user)) return json(403, { ok: false, error: 'forbidden' });

  if (action === 'list') {
    const { map } = await loadPromos(store);
    const promos = Object.values(map).sort((a, b) => (b.active - a.active) || (b.createdAt || 0) - (a.createdAt || 0));
    return json(200, { ok: true, promos }, { 'Cache-Control': 'no-store' });
  }

  if (action === 'save') {
    const p = body.promo || {};
    const code = normCode(p.code);
    const type = p.type === 'sum' ? 'sum' : 'pct';
    const value = Math.round(Number(p.value) || 0);
    const min = Math.max(0, Math.round(Number(p.min) || 0));
    if (!validCode(code)) return json(400, { ok: false, error: 'code' });
    if (value <= 0 || (type === 'pct' && value > 90) || value > 1e9) return json(400, { ok: false, error: 'value' });
    const r = await updatePromos(store, (m) => {
      if (body.isNew && m[code]) return false;
      const prev = m[code] || { uses: 0, createdAt: Date.now() };
      m[code] = { ...prev, code, type, value, min, once: p.once !== false, active: p.active !== false };
    });
    if (!r.ok) return json(409, { ok: false, error: 'exists' });
    return json(200, { ok: true });
  }

  if (action === 'delete') {
    const code = normCode(body.code);
    await updatePromos(store, (m) => { delete m[code]; });
    return json(200, { ok: true });
  }

  return json(400, { ok: false, error: 'action' });
};

export const config = { path: '/api/promo' };
