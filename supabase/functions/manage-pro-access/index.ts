import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return respond({ error: "Method not allowed" }, 405);
  }

  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) {
    return respond({ error: "Sign in as an ASAMH administrator." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Supabase URL or service role key is not configured.");
    return respond({ error: "The Pro access service is not configured." }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: userData, error: userError } = await adminClient.auth.getUser(token);
  if (userError || !userData.user) {
    return respond({ error: "Your session is invalid. Sign in again." }, 401);
  }

  const { data: adminRecord, error: adminError } = await adminClient
    .from("asamh_admins")
    .select("user_id")
    .eq("user_id", userData.user.id)
    .maybeSingle();
  if (adminError) {
    console.error("Could not verify the administrator role:", adminError.message);
    return respond({ error: "Could not verify administrator access." }, 500);
  }
  if (!adminRecord) {
    return respond({ error: "Only an ASAMH administrator can change Pro access." }, 403);
  }

  let payload: { action?: string; email?: string };
  try {
    payload = await request.json();
  } catch {
    return respond({ error: "Request body must be valid JSON." }, 400);
  }

  const action = payload.action;
  const email = payload.email?.trim().toLowerCase();
  if (!["grant", "revoke", "status"].includes(action ?? "")) {
    return respond({ error: "Choose grant, revoke, or status." }, 400);
  }
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return respond({ error: "Enter a valid account email." }, 400);
  }

  let targetUser: { id: string; email?: string } | undefined;
  for (let page = 1; page <= 1000; page += 1) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage: 1000
    });
    if (error) {
      console.error("Could not find the requested account:", error.message);
      return respond({ error: "Could not search accounts right now." }, 500);
    }
    targetUser = data.users.find((candidate) => candidate.email?.toLowerCase() === email);
    if (targetUser || data.users.length < 1000) break;
  }

  if (!targetUser) {
    return respond({ error: "No account with that email was found." }, 404);
  }

  if (action === "status") {
    const { data, error } = await adminClient
      .from("asamh_pro_memberships")
      .select("granted_at")
      .eq("user_id", targetUser.id)
      .maybeSingle();
    if (error) {
      console.error("Could not read the user's Pro status:", error.message);
      return respond({ error: "Could not read Pro status right now." }, 500);
    }
    return respond({
      email: targetUser.email,
      isPro: Boolean(data),
      grantedAt: data?.granted_at ?? null
    });
  }

  if (action === "grant") {
    const { error } = await adminClient
      .from("asamh_pro_memberships")
      .upsert(
        { user_id: targetUser.id, granted_by: userData.user.id, granted_at: new Date().toISOString() },
        { onConflict: "user_id" }
      );
    if (error) {
      console.error("Could not grant Pro access:", error.message);
      return respond({ error: "Could not grant Pro access right now." }, 500);
    }
    return respond({ email: targetUser.email, isPro: true });
  }

  const { error } = await adminClient
    .from("asamh_pro_memberships")
    .delete()
    .eq("user_id", targetUser.id);
  if (error) {
    console.error("Could not revoke Pro access:", error.message);
    return respond({ error: "Could not remove Pro access right now." }, 500);
  }
  return respond({ email: targetUser.email, isPro: false });
});
