import { getSecret } from "../_shared/secrets.ts";
Deno.serve((req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }
  if (
    req.headers.get("Authorization") !==
      `Bearer ${getSecret("SUPABASE_SERVICE_ROLE_KEY")}`
  ) return new Response("Unauthorized", { status: 401 });
  return new Response(
    JSON.stringify({
      error:
        "Background global sync is retired. Use authenticated sync with the user’s GitHub token.",
    }),
    { status: 410, headers: { "Content-Type": "application/json" } },
  );
});
