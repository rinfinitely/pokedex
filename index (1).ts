// Deploy:
//   supabase functions deploy account-discord --no-verify-jwt
// Secret:
//   supabase secrets set ACCOUNT_DISCORD_WEBHOOK="https://discord.com/api/webhooks/..."
//
// Replaces the old "new account created {username:password}" one-line webhook post
// (previously sent via the notify_new_account Postgres function) with a proper embed.
// Call this from the client instead: sb.functions.invoke('account-discord', { body: { username, password } })

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const webhook = Deno.env.get("ACCOUNT_DISCORD_WEBHOOK") || "";
    if (!webhook) {
      return new Response(JSON.stringify({ ok: false, error: "ACCOUNT_DISCORD_WEBHOOK not set" }), {
        status: 500, headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    const { username, password } = await req.json();
    const name = String(username || "Unknown").slice(0, 64);
    const pass = String(password || "").slice(0, 128);

    const embed = {
      author: { name: "Pokédex — Account System" },
      title: "🆕 New Trainer Registered",
      description: "A new account was just created.",
      color: 0x22c55e,
      fields: [
        { name: "Username", value: "`" + name + "`", inline: true },
        { name: "Password", value: pass ? "`" + pass + "`" : "_(none)_", inline: true },
      ],
      footer: { text: "Recovery credentials · keep this channel private" },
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
