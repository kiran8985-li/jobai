import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env: () => ({ NEXT_PUBLIC_SUPABASE_URL: "http://x", SUPABASE_SERVICE_ROLE_KEY: "k" }) }));
let pending = 0;
const upserts: unknown[] = [];
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      select: () => ({ is: () => Promise.resolve({ count: pending }) }),
      upsert: (row: unknown) => { upserts.push(row); return Promise.resolve({ error: null }); },
    }),
  }),
}));
import { requestInvite } from "@/app/invite-actions";
import { MAX_PENDING_REQUESTS } from "@/lib/invite-limits";

const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

describe("public invite-request flood guard", () => {
  it("stores a normal request", async () => {
    pending = 0; upserts.length = 0;
    const r = await requestInvite({}, form({ name: "Ben", email: "ben@example.com" }));
    expect(r.done).toBe(true);
    expect(upserts).toHaveLength(1);
  });
  it("stops storing once the pending cap is reached, but still answers done", async () => {
    pending = MAX_PENDING_REQUESTS; upserts.length = 0;
    const r = await requestInvite({}, form({ name: "Flood", email: "flood@example.com" }));
    expect(r.done).toBe(true);
    expect(upserts).toHaveLength(0);
  });
  it("still silently accepts the bot honeypot", async () => {
    pending = 0; upserts.length = 0;
    const r = await requestInvite({}, form({ name: "Bot", email: "bot@example.com", website: "http://spam" }));
    expect(r).toEqual({ done: true });
    expect(upserts).toHaveLength(0);
  });
});
