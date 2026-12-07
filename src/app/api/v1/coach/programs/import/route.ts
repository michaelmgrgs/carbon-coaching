import { apiUser, fail, ok } from "@/lib/api";
import { ImportError, importProgram } from "@/lib/services/programs";
import { programImportSchema } from "@/lib/validation/program-import";

/**
 * Push a full program (used by Claude). Auth: Bearer <API key>.
 * ?dryRun=1 validates and reports without saving.
 * Format: docs/PROGRAM_FORMAT.md
 */
export async function POST(req: Request) {
  const coach = await apiUser("coach");
  if (coach instanceof Response) return coach;
  const parsed = programImportSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return fail(
      "Program JSON is invalid",
      422,
      parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  const dryRun = new URL(req.url).searchParams.get("dryRun") === "1";
  try {
    const result = await importProgram(coach.id, parsed.data, { dryRun, source: "claude" });
    const base = process.env.PLATFORM_URL ?? new URL(req.url).origin;
    return ok(
      { ...result, reviewUrl: result.programId ? `${base}/coach/programs/${result.programId}` : null },
      dryRun ? 200 : 201,
    );
  } catch (e) {
    if (e instanceof ImportError) return fail(e.message, 404);
    throw e;
  }
}
