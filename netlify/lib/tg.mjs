// Общие помощники для функций: ответ JSON и проверка, что запрос пришёл из Telegram.
import crypto from 'node:crypto';

export const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

// Проверяет подпись initData от Telegram (core.telegram.org/bots/webapps). Возвращает пользователя или null.
// Строже стандартного минимума: ограничен размер, повторяющиеся поля отклоняются, hash — ровно 64 hex-символа,
// строка для подписи сортируется по имени поля, данные не старше 7 дней и не «из будущего».
export function verifyInitData(initData, botToken) {
  if (!initData || typeof initData !== 'string' || initData.length > 8192 || !botToken) return null;
  let params;
  try { params = new URLSearchParams(initData); } catch { return null; }
  const keys = [...params.keys()];
  if (new Set(keys).size !== keys.length) return null; // одно поле дважды — подделка
  const hash = params.get('hash') || '';
  if (!/^[a-f0-9]{64}$/i.test(hash)) return null;
  params.delete('hash');
  const checkString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calc = crypto.createHmac('sha256', secret).update(checkString).digest();
  const got = Buffer.from(hash, 'hex');
  if (got.length !== calc.length || !crypto.timingSafeEqual(calc, got)) return null;
  const authDate = Number(params.get('auth_date'));
  const now = Date.now() / 1000;
  if (!Number.isSafeInteger(authDate) || authDate > now + 300 || now - authDate > 7 * 24 * 3600) return null;
  try {
    const user = JSON.parse(params.get('user') || 'null');
    return user && Number.isSafeInteger(user.id) && user.id > 0 ? user : null;
  } catch {
    return null;
  }
}

export const STORE_NAME = 'maison-forfe';

// Отправка сообщения ботом. Возвращает true, если Telegram принял сообщение.
export async function tgSend(chatId, text, extra = {}) {
  const token = process.env.BOT_TOKEN;
  if (!token || !chatId) return false;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true, ...extra }),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok && j.ok;
  } catch {
    return false;
  }
}

// Кто может управлять аукционом: Telegram ID через запятую в ADMIN_IDS (по умолчанию — владелец).
export const ADMIN_IDS = (process.env.ADMIN_IDS || '349086871').split(',').map((s) => s.trim()).filter(Boolean);
export const isAdmin = (user) => !!user && ADMIN_IDS.includes(String(user.id));

export const sum = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' сум';

// Любой метод Bot API. Возвращает result или null.
export async function tgCall(method, payload) {
  const token = process.env.BOT_TOKEN;
  if (!token) return null;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok && j.ok ? j.result : null;
  } catch {
    return null;
  }
}

// Любой метод Bot API с ответом Telegram целиком: { ok, result, description }.
export async function tgApi(method, payload) {
  const token = process.env.BOT_TOKEN;
  if (!token) return { ok: false, description: 'no token' };
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return await r.json().catch(() => ({ ok: false, description: 'bad json' }));
  } catch (e) {
    return { ok: false, description: String(e) };
  }
}
