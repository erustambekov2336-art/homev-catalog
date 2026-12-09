// Новогодняя акция: −10% на все наборы с 9 по 20 декабря 2026 (время Ташкента, UTC+5).
// Те же даты — в public/index.html (const SALE). Цены со скидкой считает приложение;
// здесь — пост в канале о старте акции и строка в напоминании о корзине.
import { tgApi } from './tg.mjs';
import { appLink } from './channel.mjs';

export const SALE = {
  from: Date.UTC(2026, 11, 8, 19),      // 9 декабря 00:00 по Ташкенту
  to: Date.UTC(2026, 11, 20, 19),       // 21 декабря 00:00 по Ташкенту (20-е включительно)
  postAt: Date.UTC(2026, 11, 9, 4),     // пост в канал — 9 декабря в 09:00 по Ташкенту
  pct: 10,
};
export const saleOn = (now = Date.now()) => now >= SALE.from && now < SALE.to;
export const isSetName = (name) => /набор|сервиз/i.test(String(name || ''));

const POST_TEXT = [
  '🎄 <b>−10% на все наборы!</b>',
  '',
  'В преддверии Нового года в Maison Forfè скидка 10% на все сервизы и наборы — обеденные, чайные, кофейные.',
  '',
  '📅 С 9 по 20 декабря',
  '🏷 Скидка уже в ценах каталога — ничего вводить не нужно',
  '🚚 По Ташкенту доставим на следующий день, оплата при получении',
  '',
  'Успейте, пока наборы есть в наличии!',
].join('\n');

// Один раз за акцию: замок sale/posted в Blobs (onlyIfNew), при ошибке отправки замок снимается.
export async function salePostOnce(store, now = Date.now()) {
  const ch = process.env.CHANNEL_ID;
  if (!ch || now < SALE.postAt || now >= SALE.to) return 'skip';
  const lock = await store.setJSON('sale/posted', { at: now }, { onlyIfNew: true }).catch(() => null);
  if (!lock || lock.modified === false) return 'done';
  const link = (await appLink('sale').catch(() => '')) || '';
  const res = await tgApi('sendMessage', {
    chat_id: ch, parse_mode: 'HTML', text: POST_TEXT, link_preview_options: { is_disabled: true },
    ...(link ? { reply_markup: { inline_keyboard: [[{ text: '🛍 Открыть каталог', url: link }]] } } : {}),
  }).catch(() => null);
  if (!res?.ok) { await store.delete('sale/posted').catch(() => {}); return 'failed'; }
  return 'posted';
}
