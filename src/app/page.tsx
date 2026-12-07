import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

async function SendToHome(): Promise<null> {
  const user = await getCurrentUser();
  redirect(!user ? "/login" : user.role === "coach" ? "/coach" : "/app");
}

export default function Home() {
  return (
    <Suspense fallback={null}>
      <SendToHome />
    </Suspense>
  );
}
