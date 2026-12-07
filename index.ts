// Deploy:
//   supabase functions deploy suggestion-discord --no-verify-jwt
// Secret:
//   supabase secrets set DISCORD_SUGGESTIONS_WEBHOOK="https://discord.com/api/webhooks/..."
//
// Embed: author = "New suggestion from @user" + avatar, description = suggestion text

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const webhook = Deno.env.get("DISCORD_SUGGESTIONS_WEBHOOK") || "";
    if (!webhook) {
      return new Response(JSON.stringify({ ok: false, error: "DISCORD_SUGGESTIONS_WEBHOOK not set" }), {
        status: 500, headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    const { username, body, avatar_url } = await req.json();
    const name = String(username || "Trainer").slice(0, 32);
    const text = String(body || "").slice(0, 2000);
    const avatar = String(avatar_url || "").trim();
    const embed = {
      author: {
        name: `New suggestion from @${name}`,
        ...(avatar && /^(https?:|data:)/i.test(avatar) ? { icon_url: avatar } : {}),
      },
      description: text || "_(empty)_",
      color: 0x7c5cff,
      timestamp: new Date().toISOString(),
    };
    const r = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ embeds: [embed] }),
    });
    if (!r.ok) {
      const t = await r.text();
      return new Response(JSON.stringify({ ok: false, status: r.status, body: t }), {
        status: 502, headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String(e) }), {
      status: 500, headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
