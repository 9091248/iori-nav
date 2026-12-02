// functions/api/privacy/unlock.js
import { timingSafeEqual, buildPrivacyCookie, errorResponse, jsonResponse, MAX_TIMING_SAFE_INPUT_LENGTH } from '../../_middleware';

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 600;
const SESSION_TTL = 604800;

async function getFailCount(env, ip) {
  const value = await env.NAV_AUTH.get(`privacy_fail_${ip}`);
  return value ? parseInt(value, 10) : 0;
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';

    if ((await getFailCount(env, ip)) >= MAX_ATTEMPTS) {
      return errorResponse('尝试过于频繁，请 10 分钟后再试', 429);
    }

    const storedPassword = await env.NAV_AUTH.get('privacy_password');
    if (!storedPassword) {
      return errorResponse('尚未设置隐私密码，请先在 KV 中设置 privacy_password', 501);
    }
    if (storedPassword.length > MAX_TIMING_SAFE_INPUT_LENGTH) {
      return errorResponse('隐私密码配置错误', 500);
    }

    let password = '';
    try {
      const body = await request.json();
      password = typeof body?.password === 'string' ? body.password : '';
    } catch {
      password = '';
    }

    if (!password || !timingSafeEqual(password, storedPassword)) {
      const count = await getFailCount(env, ip);
      await env.NAV_AUTH.put(`privacy_fail_${ip}`, String(count + 1), { expirationTtl: LOCKOUT_SECONDS });
      return errorResponse('密码错误', 401);
    }

    await env.NAV_AUTH.delete(`privacy_fail_${ip}`);

    const token = crypto.randomUUID();
    await env.NAV_AUTH.put(`privacy_${token}`, Date.now().toString(), { expirationTtl: SESSION_TTL });

    const response = jsonResponse({ code: 200, message: '已解锁' });
    response.headers.set('Set-Cookie', buildPrivacyCookie(token, { maxAge: SESSION_TTL }));
    return response;
  } catch (e) {
    return errorResponse(`解锁失败: ${e.message}`, 500);
  }
}
