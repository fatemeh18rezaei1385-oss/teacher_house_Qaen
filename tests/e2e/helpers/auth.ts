import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

export type UserRole = 'ADMIN' | 'RECEPTION';

export interface RoleCredentials {
  username: string;
  password: string;
}

export interface AuthSession {
  token: string;
  user: {
    id: string;
    username: string;
    role: UserRole;
    full_name?: string;
  };
}

// کش توکن در حافظه برای جلوگیری از برخورد با محدودیت نرخ ورود (max: 5 درخواست در ۱۵ دقیقه برای /api/auth/login)
const sessionCache: Partial<Record<UserRole, AuthSession>> = {};

let phoneCounter = Math.floor(Math.random() * 9000) + 1000;

export function getRoleCredentials(role: UserRole): RoleCredentials | null {
  if (role === 'ADMIN') {
    const username = (
      process.env.E2E_ADMIN_USERNAME ||
      process.env.INITIAL_ADMIN_USERNAME ||
      'admin'
    ).trim();
    const password = (
      process.env.E2E_ADMIN_PASSWORD ||
      process.env.INITIAL_ADMIN_PASSWORD ||
      ''
    ).trim();
    if (!username || !password) return null;
    return { username, password };
  }

  const username = (process.env.E2E_RECEPTION_USERNAME || '').trim();
  const password = (process.env.E2E_RECEPTION_PASSWORD || '').trim();
  if (!username || !password) return null;
  return { username, password };
}

export function hasCredentials(role: UserRole): boolean {
  return getRoleCredentials(role) !== null;
}

export function requireRoleCredentials(role: UserRole): RoleCredentials {
  const creds = getRoleCredentials(role);
  if (!creds) {
    const envHint =
      role === 'ADMIN'
        ? 'E2E_ADMIN_PASSWORD (یا INITIAL_ADMIN_PASSWORD)'
        : 'E2E_RECEPTION_USERNAME و E2E_RECEPTION_PASSWORD';
    test.skip(true, `متغیرهای محیطی برای نقش ${role} تنظیم نشده‌اند: ${envHint}`);
    throw new Error(`Missing E2E credentials for ${role}`);
  }
  return creds;
}

export async function loginFresh(
  request: APIRequestContext,
  role: UserRole
): Promise<AuthSession> {
  const creds = requireRoleCredentials(role);
  const response = await request.post('/api/auth/login', {
    data: {
      username: creds.username,
      password: creds.password,
    },
  });

  if (response.status() === 429) {
    throw new Error(
      'محدودیت نرخ ورود (/api/auth/login - حداکثر ۵ تلاش در ۱۵ دقیقه) فعال شده است.'
    );
  }

  expect(response.status(), `ورود با نقش ${role} باید موفق باشد`).toBe(200);
  const body = await response.json();
  expect(body.token).toBeTruthy();
  expect(body.user?.role).toBe(role);

  const session: AuthSession = {
    token: body.token,
    user: body.user,
  };
  sessionCache[role] = session;
  return session;
}

export async function loginAs(
  request: APIRequestContext,
  role: UserRole
): Promise<AuthSession> {
  const cached = sessionCache[role];
  if (cached?.token) {
    return cached;
  }
  return loginFresh(request, role);
}

export function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function logout(
  request: APIRequestContext,
  token?: string
): Promise<void> {
  if (!token) return;
  const response = await request.post('/api/auth/logout', {
    headers: authHeaders(token),
  });
  expect(response.ok()).toBeTruthy();
}

export async function attachTokenToPage(
  page: Page,
  token: string
): Promise<void> {
  await page.addInitScript((jwt: string) => {
    window.localStorage.setItem('barino_token', jwt);
  }, token);
}

export function uniquePhone(): string {
  phoneCounter = (phoneCounter + 1) % 999999;
  const suffix = String(phoneCounter).padStart(6, '0');
  const tail = String(Date.now()).slice(-3);
  return `09${suffix}${tail}`;
}

export function uniqueLabel(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

export function futureDateRange(
  offsetDays: number,
  nights = 1
): { check_in_date: string; check_out_date: string } {
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + offsetDays);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + nights);
  return {
    check_in_date: start.toISOString().slice(0, 10),
    check_out_date: end.toISOString().slice(0, 10),
  };
}

export function todayGregorian(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function futureIsoDateTime(offsetDays: number, hourUtc = 10): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d.toISOString();
}

export async function safeCleanup(
  request: APIRequestContext,
  token: string,
  method: 'DELETE' | 'POST',
  url: string,
  data?: Record<string, unknown>
): Promise<void> {
  try {
    await request.fetch(url, {
      method,
      headers: authHeaders(token),
      data,
    });
  } catch {
    // پاک‌سازی در afterEach نباید علت خطای اصلی تست را پنهان کند
  }
}
