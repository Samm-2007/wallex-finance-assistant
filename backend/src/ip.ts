import { sql } from "./db";
import { wallex } from "./wallex";

// IP services queried directly (same route the backend uses to reach Wallex, not via VPN-proxied hosts)
const SOURCES = ["https://icanhazip.com", "https://checkip.amazonaws.com", "https://api.ipify.org"];

export type IpStatus = {
  ip: string | null; source: string | null; allowedIp: string | null;
  match: boolean | null; changed: boolean; wallexOk: boolean | null; wallexError: string | null;
  previousIp: string | null; checkedAt: string;
};
let last: IpStatus | null = null;

async function fetchIp(): Promise<{ ip: string; source: string } | null> {
  for (const s of SOURCES) {
    try {
      const r = await fetch(s, { signal: AbortSignal.timeout(6000) });
      const ip = (await r.text()).trim();
      if (/^[\d.:a-f]+$/i.test(ip)) return { ip, source: s };
    } catch {}
  }
  return null;
}

export async function getSetting(k: string) {
  const [r] = await sql`SELECT value FROM settings WHERE key=${k}`;
  return r?.value ?? null;
}
export async function setSetting(k: string, v: string | null) {
  await sql`INSERT INTO settings (key,value) VALUES (${k},${v}) ON CONFLICT (key) DO UPDATE SET value=${v}, updated_at=now()`;
}

export async function checkIp(): Promise<IpStatus> {
  const got = await fetchIp();
  const allowedIp = (await getSetting("allowed_ip")) ?? process.env.WALLEX_ALLOWED_IP ?? null;
  const [prev] = await sql`SELECT ip FROM ip_history ORDER BY last_seen DESC LIMIT 1`;
  let changed = false;
  if (got) {
    if (prev?.ip === got.ip) await sql`UPDATE ip_history SET last_seen=now() WHERE id=(SELECT id FROM ip_history ORDER BY last_seen DESC LIMIT 1)`;
    else {
      await sql`INSERT INTO ip_history (ip,source) VALUES (${got.ip},${got.source})`;
      if (prev) {
        changed = true;
        await sql`INSERT INTO agent_log (agent,message) VALUES ('ip-monitor', ${`IP عوض شد: ${prev.ip} → ${got.ip}`})`;
        await sql`INSERT INTO action_items (title,detail,priority) VALUES (${`IP جدید را در والکس ثبت کنید: ${got.ip}`},
          ${`IP قبلی ${prev.ip} بود. در تنظیمات کلید API والکس IP مجاز را به ${got.ip} تغییر دهید و در پنل «ثبت به‌عنوان IP مجاز» بزنید.`}, 'critical')`;
      }
    }
  }
  // real connectivity test with the key (private endpoint)
  let wallexOk: boolean | null = null, wallexError: string | null = null;
  if (wallex.hasKey()) {
    try { await wallex.balances(); wallexOk = true; }
    catch (e: any) { wallexOk = false; wallexError = e.message.slice(0, 200); }
  }
  if (last?.wallexOk === true && wallexOk === false)
    await sql`INSERT INTO agent_log (agent,message) VALUES ('ip-monitor', ${"اتصال خصوصی والکس قطع شد: " + wallexError})`;

  last = {
    ip: got?.ip ?? null, source: got?.source ?? null, allowedIp,
    match: got && allowedIp ? got.ip === allowedIp : null,
    changed: changed || (last?.changed ?? false), wallexOk, wallexError,
    previousIp: prev?.ip && prev.ip !== got?.ip ? prev.ip : (last?.previousIp ?? null),
    checkedAt: new Date().toISOString(),
  };
  return last;
}
export const lastIp = () => last;
export const ackChange = () => { if (last) last.changed = false; };
