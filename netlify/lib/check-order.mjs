// Сервер сам пересчитывает сумму заказа по каталогу (data.json на этом же сайте).
// Телефон присылает только id и количество — цены берём из каталога, акцию −10% на наборы считаем так же, как приложение.
// Если сумма не совпала — заказ всё равно уходит, но менеджер видит предупреждение и правильную сумму.
import { SALE } from './sale.mjs';

const DATA_PATH = '/uploads/homev-catalog-redesign/data.json';
export const isSet = (it) => /набор/i.test(`${it.type || ''} ${it.name || ''}`);
export const salePrice = (uzs) => Math.round((uzs * (100 - SALE.pct)) / 100 / 1000) * 1000;

let cache = null; // { at, map }
export async function loadCatalog(origin) {
  if (cache && Date.now() - cache.at < 5 * 60 * 1000) return cache.map;
  const r = await fetch(new URL(DATA_PATH, origin), { headers: { 'cache-control': 'no-cache' } });
  if (!r.ok) throw new Error('catalog ' + r.status);
  const list = await r.json();
  const map = Object.create(null);
  for (const it of list) if (it && typeof it.id === 'string') map[it.id] = it;
  cache = { at: Date.now(), map };
  return map;
}

// Сумма по каталогу при включённой/выключенной акции
function subtotal(map, items, saleOn) {
  let sub = 0;
  for (const [id, q] of items) {
    const it = map[id];
    if (!it) return { err: `товара ${id} нет в каталоге` };
    const base = Number(it.price_uzs) || 0;
    sub += (saleOn && isSet(it) ? salePrice(base) : base) * q;
  }
  return { sub };
}

// Возвращает { ok, expected, note }. ok=true — сумма совпала с каталогом.
export async function checkOrderTotal(origin, rawItems, clientSub, now = Date.now()) {
  if (!Array.isArray(rawItems) || !rawItems.length || rawItems.length > 100) return { ok: false, note: '⚠️ В заказе нет списка товаров — сверьте состав и цены вручную.' };
  const items = [];
  for (const x of rawItems) {
    const id = Array.isArray(x) && typeof x[0] === 'string' ? x[0] : '';
    const q = Array.isArray(x) ? Number(x[1]) : 0;
    if (!/^[\w-]{1,40}$/.test(id) || !Number.isInteger(q) || q < 1 || q > 999) return { ok: false, note: '⚠️ Состав заказа повреждён — сверьте товары и цены вручную.' };
    items.push([id, q]);
  }
  let map;
  try { map = await loadCatalog(origin); } catch { return { ok: true, unchecked: true }; } // каталог недоступен — не мешаем заказу
  // У телефона могут отставать часы: на стыке начала/конца акции принимаем любой из двух вариантов.
  const on = now >= SALE.from && now < SALE.to;
  const edge = Math.min(Math.abs(now - SALE.from), Math.abs(now - SALE.to)) < 2 * 3600 * 1000;
  const a = subtotal(map, items, on);
  if (a.err) return { ok: false, note: `⚠️ Цены не проверены: ${a.err}. Сверьте заказ вручную.` };
  const sum = Number(clientSub) || 0;
  if (a.sub === sum) return { ok: true, expected: a.sub };
  if (edge) { const b = subtotal(map, items, !on); if (b.sub === sum) return { ok: true, expected: b.sub }; }
  const fmt = (n) => Math.round(n).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' сум';
  return { ok: false, expected: a.sub, note: `⚠️ Сумма не совпадает с каталогом: в заказе ${fmt(sum)}, по каталогу ${fmt(a.sub)}. Считайте по каталогу.` };
}
