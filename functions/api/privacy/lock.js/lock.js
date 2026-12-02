// functions/api/privacy/lock.js
import { getPrivacyToken, jsonResponse } from '../../_middleware';

export async function onRequestPost(context) {
  const { request, env } = context;

  const token = getPrivacyToken(request);
  if (token) {
    await env.NAV_AUTH.delete(`privacy_${token}`);
  }

  const response = jsonResponse({ code: 200, message: '已锁定' });
  response.headers.set('Set-Cookie', 'privacy_session=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax');
  return response;
}
