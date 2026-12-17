import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyFolder } from "@/lib/account/data";

/** A fake storage bucket: a set of file paths, listed folder by folder like Supabase does. */
function fakeDb(paths: string[]) {
  const files = new Set(paths);
  const storage = {
    from: () => ({
      list: async (folder: string, { limit }: { limit: number }) => {
        const seen = new Map<string, { name: string; id: string | null }>();
        for (const p of files) {
          if (!p.startsWith(folder + "/")) continue;
          const rest = p.slice(folder.length + 1);
          const [head, ...more] = rest.split("/");
          seen.set(head, { name: head, id: more.length ? null : `id-${p}` });
        }
        return { data: [...seen.values()].slice(0, limit) };
      },
      remove: async (list: string[]) => { list.forEach((p) => files.delete(p)); return { data: [] }; },
    }),
  };
  return { db: { storage } as unknown as SupabaseClient, files };
}

describe("delete my data: stored files", () => {
  it("removes every file, including robot screenshots in a sub-folder and more than 100 files", async () => {
    const paths = [...Array.from({ length: 230 }, (_, i) => `u1/job-${i}.pdf`), "u1/robot/a1.png", "u1/robot/a2.png", "u2/keep.pdf"];
    const { db, files } = fakeDb(paths);
    await emptyFolder(db, "tailored", "u1");
    expect([...files]).toEqual(["u2/keep.pdf"]);
  });
});
