import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import type { User } from "@/db/schema";

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(message: string, status = 400, details?: unknown) {
  return NextResponse.json({ error: message, ...(details ? { details } : {}) }, { status });
}

/** Resolve the caller and enforce their role, or return an error response. */
export async function apiUser(role: "coach" | "athlete"): Promise<User | Response> {
  const user = await getApiUser();
  if (!user) return fail("Not signed in", 401);
  if (user.role !== role) return fail("Forbidden", 403);
  return user;
}
