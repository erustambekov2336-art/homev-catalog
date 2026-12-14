// «Поделиться товаром» карточкой: фото, название, цена и кнопка «Открыть в Maison Forfè».
// Приложение присылает id товара и initData; сервер готовит сообщение через Bot API savePreparedInlineMessage,
// а приложение показывает окно выбора чата (Telegram.WebApp.shareMessage, Bot API 8.0+).
// Цену и фото берём из каталога на сервере — подменить их из приложения нельзя.
import { json, verifyInitData, tgApi } from '../lib/tg.mjs';
import { appLink } from '../lib/channel.mjs';
import { loadCatalog, isSet, salePrice } from '../lib/check-order.mjs';
import { saleOn } from '../lib/sale.mjs';

const PHOTOS = '/uploads/homev-catalog-redesign/photos/';
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const num = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\s/g, ' ');

export default async (req) => {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'method' });
  let body;
  try { body = await req.json(); } catch { return json(400, { ok: false, error: 'bad_json' }); }
  const user = verifyInitData(body?.initData, process.env.BOT_TOKEN);
  if (!user) return json(403, { ok: false, error: 'not_telegram' });
  const id = typeof body?.id === 'string' && /^[\w-]{1,40}$/.test(body.id) ? body.id : '';
  const lang = body?.lang === 'uz' || body?.lang === 'uzc' ? body.lang : 'ru';
  if (!id) return json(400, { ok: false, error: 'bad_id' });

  let it;
  try { it = (await loadCatalog(req.url))[id]; } catch { return json(502, { ok: false, error: 'catalog' }); }
  if (!it || !it.photo) return json(404, { ok: false, error: 'not_found' });

  const base = Number(it.price_uzs) || 0;
  const onSale = saleOn() && isSet(it);
  const price = onSale ? salePrice(base) : base;
  const L = {
    ru: { cur: 'сум', was: 'было', open: '🛍 Открыть в Maison Forfè', tail: 'Иранский фарфор в Ташкенте · доставка на следующий день' },
    uz: { cur: 'so‘m', was: 'avval', open: '🛍 Maison Forfè’da ochish', tail: 'Toshkentda Eron chinnisi · ertasi kuni yetkazib beramiz' },
    uzc: { cur: 'сўм', was: 'аввал', open: '🛍 Maison Forfè’да очиш', tail: 'Тошкентда Эрон чинниси · эртаси куни етказиб берамиз' },
  }[lang];
  const caption = [
    `<b>${esc(it.name)}</b>`,
    onSale ? `<b>${num(price)} ${L.cur}</b>  <s>${num(base)}</s> · −10%`
      : Number(it.was_uzs) > base ? `<b>${num(price)} ${L.cur}</b>  <s>${num(Number(it.was_uzs))}</s> · −${Math.round((1 - base / Number(it.was_uzs)) * 100)}%`
      : `<b>${num(price)} ${L.cur}</b>`,
    '',
    L.tail,
  ].join('\n');

  const origin = new URL(req.url).origin;
  const photoUrl = origin + PHOTOS + encodeURIComponent(it.photo);
  const thumbUrl = origin + PHOTOS + 't/' + encodeURIComponent(it.photo);
  const link = await appLink('i_' + id).catch(() => '');

  const r = await tgApi('savePreparedInlineMessage', {
    user_id: user.id,
    result: {
      type: 'photo',
      id: ('p' + id + Date.now().toString(36)).slice(0, 64),
      photo_url: photoUrl,
      thumbnail_url: thumbUrl,
      caption,
      parse_mode: 'HTML',
      ...(link ? { reply_markup: { inline_keyboard: [[{ text: L.open, url: link }]] } } : {}),
    },
    allow_user_chats: true,
    allow_bot_chats: false,
    allow_group_chats: true,
    allow_channel_chats: true,
  });
  if (!r?.ok || !r.result?.id) {
    console.error('share: savePreparedInlineMessage failed', r?.description);
    return json(502, { ok: false, error: 'telegram' });
  }
  return json(200, { ok: true, msgId: r.result.id }, { 'Cache-Control': 'no-store' });
};

export const config = { path: '/api/share' };
