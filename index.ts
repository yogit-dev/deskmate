import { createClient } from "npm:@supabase/supabase-js@2";

const OWNER_EMAIL = "yogitmeenawat2@gmail.com";
const cors = {
  "Access-Control-Allow-Origin": "*", // localhost and your site; login is checked below
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, req.headers.get("apikey") ?? "");
  const { data, error } = await supabase.auth.getUser(token);
  if (error || data.user?.email !== OWNER_EMAIL) return json({ error: "Not allowed" }, 401);

  const { messages, response_format } = await req.json();
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${Deno.env.get("OPENROUTER_API_KEY")}`,
    },
    body: JSON.stringify({ model: "openrouter/free", messages, response_format }),
  });
  return json(await res.json(), res.status);
});
