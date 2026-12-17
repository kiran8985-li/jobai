import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * The robot runs on our own server and opens links that come from job listings. A hostile listing could
 * point it at the server itself or the private network (for example a cloud provider's metadata address,
 * which can expose secrets). So it may only reach public internet addresses: every request, including
 * redirects and the page's own requests, is checked. If an address cannot be checked, it is refused.
 */

const NAMES = /^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.lan|.*\.home|.*\.corp)$/i;

/** True for loopback, private, link-local, carrier-grade NAT, multicast and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    if (x === "::" || x === "::1") return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x);
    if (mapped) return isPrivateAddress(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(x);
  }
  return true;
}

const cache = new Map<string, { ok: boolean; at: number }>();

/** True only when every address the host name points to is public. */
export async function isPublicHost(hostname: string): Promise<boolean> {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || NAMES.test(host)) return false;
  if (isIP(host)) return !isPrivateAddress(host);
  const hit = cache.get(host);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.ok;
  let ok = false;
  try {
    const addrs = await lookup(host, { all: true });
    ok = addrs.length > 0 && addrs.every((a) => !isPrivateAddress(a.address));
  } catch {
    ok = false;
  }
  cache.set(host, { ok, at: Date.now() });
  return ok;
}

/** A link the robot may open: http(s) only, to a public host. */
export async function isSafeUrl(url: string): Promise<boolean> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  if (u.username || u.password) return false;
  return isPublicHost(u.hostname);
}
