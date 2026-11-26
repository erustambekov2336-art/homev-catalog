// Кто открыл мини-апп: владелец (видит статистику, управление аукционом и промокодами) или клиент.
import { json, verifyInitData, isAdmin } from '../lib/tg.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json(405, { ok: false });
  let body;
  try { body = await req.json(); } catch { return json(400, { ok: false }); }
  const user = verifyInitData(body?.initData, process.env.BOT_TOKEN);
  if (!user) return json(200, { ok: false, guest: true });
  return json(200, { ok: true, isAdmin: isAdmin(user) }, { 'Cache-Control': 'no-store' });
};

export const config = { path: '/api/me' };
