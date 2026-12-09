/* =====================================================================================================
   theme.css — full restyle. Loaded LAST so it overrides styles.css / features.css without touching them.
   · Everything (dex, trading, matches, community, codes, chat, modals): PGTrade-style flat dark UI
       near-black canvas, flat charcoal cards, hairline borders, one indigo accent, pill filters, rounded 12px.
   · Profiles, badges, clan tags, leaderboard rows: Krunker Social look
       sharp-cornered slabs, banner header, big square avatar, [CLAN] tags, uppercase stat tiles, red accent.
   Delete the <link> to this file in index.html to go back to the old look.
   ===================================================================================================== */
:root {
  color-scheme: dark;
  --bg: #0a0a0f;
  --panel: #12121a;
  --panel2: #1a1a25;
  --line: #262633;
  --muted: #8b8b9e;
  --text: #f1f1f6;
  --cyan: #8b8cff;        /* main accent (kept under the old variable name so every old rule picks it up) */
  --accent: #6366f1;
  --accent-soft: #6366f11f;
  --gold: #f5c451;
  --green: #4ade80;
  --red: #f87171;
  --kr: #eb5656;          /* Krunker red, profiles only */
  --kr-bg: #15151a;
  --kr-line: #2a2a33;
}
body {
  background: var(--bg) !important;
  font-family: Oxanium, Inter, system-ui, "Segoe UI", sans-serif;
}
body::before { content: ""; position: fixed; inset: 0; z-index: -1; pointer-events: none;
  background: radial-gradient(900px 420px at 50% -120px, #6366f118, transparent 70%); }
::selection { background: #6366f155; }
::-webkit-scrollbar { width: 10px; height: 10px; } ::-webkit-scrollbar-thumb { background: #2a2a38; border-radius: 10px; } ::-webkit-scrollbar-track { background: transparent; }

/* ---------- header / nav ---------- */
header { background: #0a0a0fe6 !important; border-bottom: 1px solid var(--line); padding: 14px 28px; }
header h1 { letter-spacing: .01em; }
.sub { color: var(--muted); }
.logo { background: var(--accent-soft) !important; border: 1px solid #6366f144 !important; border-radius: 12px !important; }
.donate, .installbtn { background: var(--panel) !important; color: var(--text) !important; border: 1px solid var(--line) !important; border-radius: 10px !important; }
.donate:hover, .installbtn:hover { border-color: var(--accent) !important; }

.viewbar {
  display: flex;
  align-items: stretch;
  gap: 4px;
  padding: 4px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 14px;
  overflow-x: auto;
  width: 100%;
  box-sizing: border-box;
}
/* Stretch every tab evenly across the bar (no dead space after Admin) */
.viewbar > .viewbtn {
  flex: 1 1 0;
  min-width: 0;
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  background: transparent !important;
  border: 0 !important;
  border-radius: 10px !important;
  padding: 9px 10px !important;
  color: var(--muted) !important;
  white-space: nowrap;
  transition: background .15s, color .15s;
  text-align: center;
}
.viewbtn:hover { background: var(--panel2) !important; color: var(--text) !important; }
.viewbtn.active { background: var(--accent) !important; color: #fff !important; box-shadow: 0 4px 14px #6366f155; }
/* Cloud / install tools sit after tabs without leaving an empty flex hole */
.viewbar > .viewtools {
  margin-left: 4px;
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 6px;
}
.viewbar > .viewtools:empty { display: none; }
.cloudstat { background: var(--panel2) !important; border: 1px solid var(--line) !important; border-radius: 99px !important; color: var(--muted) !important; }
.cloudstat[data-state="on"], .cloudstat[data-state="ok"] { color: var(--green) !important; }

/* ---------- surfaces ---------- */
.stat, .panel, .modal, .pick, .xmodal { background: var(--panel) !important; border: 1px solid var(--line) !important; border-radius: 14px !important; box-shadow: none !important; }
.stat small { color: var(--muted); text-transform: uppercase; letter-spacing: .06em; font-size: 11px; }
.stat strong { font-weight: 700; }
.progress, .spBar { background: #1d1d29 !important; height: 6px; }
.progress > i, .spBar > i { background: linear-gradient(90deg, var(--accent), #8b8cff) !important; }
.sectionhead { color: var(--text); }
.muted { color: var(--muted); }

/* ---------- controls ---------- */
input, select, textarea { background: #0e0e15 !important; color: var(--text) !important; border: 1px solid var(--line) !important; border-radius: 10px !important; }
input:focus, select:focus, textarea:focus { outline: none; border-color: var(--accent) !important; box-shadow: 0 0 0 3px #6366f133; }
button { font-family: inherit; }
.toolbar button, .tradebtns button, .modalactions button, .pickfoot button, #reset, #export, #import, .checkall {
  background: var(--panel2); color: var(--text); border: 1px solid var(--line); border-radius: 10px; }
.toolbar button:hover, .tradebtns button:hover, .modalactions button:hover, .pickfoot button:hover, .checkall:hover { border-color: var(--accent); }
button.primary, .xbtn.primary, .modalactions .primary, .tradebtns .primary { background: var(--accent) !important; color: #fff !important; border-color: var(--accent) !important; }
button.primary:hover, .xbtn.primary:hover { filter: brightness(1.12); }
.xbtn { background: var(--panel2); border: 1px solid var(--line); border-radius: 10px; }
.xbtn:hover { border-color: var(--accent); }
.xbtn.danger { color: var(--red); border-color: #5b2430; }

/* ---------- tabs / pills (PGTrade style) ---------- */
.tradeTabs { border-bottom: 1px solid var(--line); }
.tradeTabs .ttab.active, .spTab.active { color: #fff; border-bottom-color: var(--accent); }
.mfilt { background: var(--panel); border-color: var(--line); border-radius: 99px; }
.mfilt.active { background: var(--accent-soft); border-color: var(--accent); color: #c7c8ff; }
.ttabN { background: var(--accent); color: #fff; }

/* ---------- Pokémon cards ---------- */
.grid { gap: 10px; }
.card { background: var(--panel) !important; border: 1px solid var(--line) !important; border-radius: 12px !important; transition: transform .15s, border-color .15s, box-shadow .15s; }
.card:hover { border-color: #4a4a66 !important; transform: translateY(-2px); box-shadow: 0 8px 22px #00000066; }
.card.caught { background: linear-gradient(160deg, #15241c, var(--panel)) !important; border-color: #2f6b49 !important; }
.skel { background: linear-gradient(90deg, #14141d, #1c1c28, #14141d) !important; }

/* ---------- trading + matches (PGTrade-like columns and cards) ---------- */
.tradebar { background: var(--panel) !important; }
.tcol h2 { letter-spacing: .01em; }
.pickbtn { background: var(--accent-soft) !important; color: #c7c8ff !important; border: 1px solid #6366f155 !important; border-radius: 99px !important; }
.titem { background: var(--panel2) !important; border: 1px solid var(--line) !important; border-radius: 12px !important; }
.xcodecard { background: var(--panel2) !important; border: 1px solid var(--line) !important; border-radius: 12px !important; transition: border-color .15s, transform .15s; }
.xcodecard:hover { border-color: var(--accent) !important; transform: translateY(-2px); }
.xchip { background: var(--accent-soft) !important; border: 1px solid #6366f144 !important; color: #c7c8ff !important; }
.xchip.hi { background: #4ade8022 !important; border-color: #4ade8077 !important; color: #b8f5cd !important; }
.xtag { border-radius: 99px; background: var(--panel); }
.xtag.two { background: #4ade8022 !important; color: #86efac !important; border-color: #4ade8055 !important; }
.empty { color: var(--muted); }

/* ---------- chat ---------- */
#chat, #chatBubble { background: var(--panel) !important; border-color: var(--line) !important; }
#chatBubble { border-radius: 99px !important; }
.chatsend { background: var(--panel) !important; border-color: var(--line) !important; }

/* =====================================================================================================
   KRUNKER SOCIAL — profiles, badges, clan tags, leaderboard
   ===================================================================================================== */
.profileHolder { max-width: 960px; margin: 0 auto; }
.profileHolder .xbtn.profBackBtn { margin-bottom: 10px; border-radius: 4px; background: var(--kr-bg); text-transform: uppercase; letter-spacing: .08em; font-size: 11px; }

/* slab */
.profileHolder .scrollItemNew, .profileHolder .scrollItemNew.profileShell {
  background: var(--kr-bg) !important; border: 1px solid var(--kr-line) !important; border-radius: 4px !important; box-shadow: 0 6px 0 #0000004d; }
.profileShell.scrollItemNew { min-height: 176px; padding: 18px 20px; border-top: 3px solid var(--kr) !important; }
.profileShell.scrollItemNew.hasBanner { background-image: linear-gradient(90deg, #15151aee 0%, #15151a99 55%, #15151a55 100%), var(--profile-banner) !important; }

/* avatar: big square with red corner like the Krunker social card */
#leftProfile { margin-right: 18px; }
.profilePic, .profilePicEmoji { width: 120px !important; height: 120px !important; border-radius: 4px !important; border: 2px solid var(--kr-line) !important; background-color: #0e0e12; object-fit: cover; box-shadow: 4px 4px 0 #0006; }
.profilePicEmoji { display: grid; place-items: center; font-size: 56px; }

/* name + clan tag + badges */
.leftTopHolder { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 6px; }
.leftTopHolder .profileName, .profileName { font-size: 26px !important; font-weight: 800; letter-spacing: .02em; text-shadow: 2px 2px 0 #0008; }
.clanLink { display: inline-block; font-weight: 800 !important; font-size: 18px !important; letter-spacing: .04em; margin-left: 2px !important; padding: 0; border-radius: 0; background: transparent; text-shadow: 1px 1px 0 #0009; cursor: pointer; }
.clanLink:hover { background: transparent; text-decoration: underline !important; opacity: .9; }
.lookFields { display: flex; flex-direction: column; gap: 14px; margin: 12px 0 4px; }
.lookField { display: flex; flex-direction: column; gap: 6px; }
.lookLabel { font-size: 13px; font-weight: 600; color: var(--text, #e8e8ef); }
.lookField input[type=file] {
  display: block; width: 100%; padding: 10px 12px; border-radius: 10px;
  border: 1px solid var(--line, #2a3544); background: #0e1520; color: var(--muted, #9aa4b2);
  font: inherit; cursor: pointer;
}
.clanPage { max-width: 720px; margin: 0 auto; padding: 16px 12px 48px; }
.clanBackBtn { margin-bottom: 12px; }
.clanInfoCard {
  background: #12131a; border: 1px solid #2a2b36; border-radius: 12px;
  padding: 16px; margin-bottom: 14px;
}
.clanLogoWrap { margin-bottom: 8px; }
.clanLogoP {
  width: 56px; height: 56px; border-radius: 12px; border: 2px solid;
  display: grid; place-items: center; font-weight: 800; font-size: 14px;
  color: #fff; letter-spacing: .04em;
}
.clanInfH { position: relative; }
.clanTag { font-size: 24px; font-weight: 800; letter-spacing: .04em; }
.clanBy { color: rgba(255,255,255,.35); font-size: 14px; }
.clanBy .lName, .clanMemName {
  color: #9ecbff; text-decoration: none; font-weight: 600; cursor: pointer;
}
.clanBy .lName:hover, .clanMemName:hover { text-decoration: underline; color: #fff; }
.clanCaughtTotal { float: right; color: rgba(255,255,255,.5); font-size: 14px; margin-top: 4px; }
.clanPctLine { margin-top: 4px; color: rgba(255,255,255,.5); clear: both; }
.clanPctBig { font-size: 26px; color: rgba(255,255,255,.55); font-weight: 700; }
.clanStatH {
  margin-top: 14px; display: grid; gap: 6px;
  color: rgba(255,255,255,.5); font-size: 13px;
}
.clanStatH > div { display: flex; justify-content: space-between; }
.clanStatH span { color: rgba(255,255,255,.55); }
.clanButRow { margin-top: 16px; margin-bottom: 4px; display: flex; gap: 10px; flex-wrap: wrap; }
.clanBut {
  display: inline-block; padding: 8px 16px; border-radius: 8px;
  font-weight: 700; font-size: 13px; text-decoration: none; color: #fff;
  border: 0; cursor: pointer;
}
.clanButDiscord { background: #659ad6; }
.clanButMuted { background: #2a2b36; color: rgba(255,255,255,.4); cursor: default; }
.clanDesc { margin-top: 12px; color: rgba(255,255,255,.45); font-size: 13px; line-height: 1.45; }
.clanRoster { background: #12131a; border: 1px solid #2a2b36; border-radius: 12px; padding: 12px 10px 18px; }
.clanRoleSec { margin-top: 14px; }
.clanRoleSec:first-child { margin-top: 4px; }
.clanRoleHead {
  font-size: 18px; background: rgba(255,255,255,.08); padding: 4px 12px;
  border-radius: 6px; color: rgba(255,255,255,.55); font-weight: 700; margin-bottom: 6px;
}
.clanRoleCount { float: right; color: rgba(255,255,255,.35); font-weight: 600; font-size: 14px; }
.clanRoleBody { padding: 4px 6px; }
.clanMemRow {
  display: flex; align-items: center; gap: 8px; padding: 5px 4px;
  border-bottom: 1px solid rgba(255,255,255,.04);
}
.clanMemAv { width: 28px; height: 28px; border-radius: 999px; object-fit: cover; flex: none; }
.clanMemStats { margin-left: auto; display: flex; gap: 10px; color: rgba(255,255,255,.45); font-size: 12px; }
.clanEmpty { color: rgba(255,255,255,.4); padding: 4px 8px; font-size: 13px; }
.leftMidHolder { color: #8a8a96; text-transform: uppercase; letter-spacing: .1em; font-size: 11px; margin: 2px 0 8px; }
.leftMidHolder span { color: #cfcfd6; }
.follL { font-weight: 800; font-size: 20px; color: #fff !important; }
.follCount { text-transform: uppercase; letter-spacing: .1em; font-size: 10px !important; color: #8a8a96 !important; }
.follL:hover { text-decoration: none !important; color: var(--kr) !important; }

/* action buttons: flat Krunker buttons */
.bottomBtn { background: #24242d !important; color: #e8e8ee !important; border: 0 !important; border-radius: 3px !important; padding: 7px 16px !important; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; font-size: 11px !important; box-shadow: 0 3px 0 #0c0c10; transition: transform .08s, background .15s; }
.bottomBtn:hover { background: #30303c !important; }
.bottomBtn:active { transform: translateY(2px); box-shadow: 0 1px 0 #0c0c10; }
.bottomBtn.follow { background: var(--kr) !important; color: #fff !important; box-shadow: 0 3px 0 #9e2f2f; }
.bottomBtn.follow:hover { background: #f26a6a !important; }
.bottomBtn.follow.isFollowing { background: #24242d !important; color: #cfcfd6 !important; box-shadow: 0 3px 0 #0c0c10; }
.bottomBtn.follow.isFollowing:hover { background: #3a2226 !important; color: #ff9a9a !important; }
.matIconBtn { border-radius: 3px; }

/* tabs under the header slab */
.profileNav { margin: 14px 0 10px; }
.profileTabs { border-bottom: 2px solid var(--kr-line) !important; }
.profileTab { text-transform: uppercase; letter-spacing: .1em; font-weight: 800; font-size: 12px; color: #8a8a96 !important; border-bottom: 3px solid transparent; margin-bottom: -2px; }
.profileTab:hover { color: #fff !important; }
.profileTab.pTabA { color: #fff !important; border-bottom-color: var(--kr) !important; }

/* section heads + stat tiles */
.scrollItemHead { text-transform: uppercase; letter-spacing: .12em; font-size: 12px !important; font-weight: 800 !important; color: #b9b9c4 !important; padding-bottom: 6px; border-bottom: 1px solid var(--kr-line); margin-bottom: 10px !important; }
.profileHolder .xcardstats { gap: 8px !important; }
.profileHolder .xcardstats > div { background: #1b1b22; border: 1px solid var(--kr-line); border-left: 3px solid var(--kr); border-radius: 3px; padding: 10px 12px; }
.profileHolder .xcardstats small { text-transform: uppercase; letter-spacing: .1em; font-size: 10px; color: #8a8a96; }
.profileHolder .xcardstats b { font-size: 20px; font-weight: 800; color: #fff; }
.profileHolder .spBar { border-radius: 0; height: 8px; } .profileHolder .spBar > i { background: var(--kr) !important; }
.profileHolder .xchip { border-radius: 3px !important; background: #1b1b22 !important; border: 1px solid var(--kr-line) !important; color: #e8e8ee !important; }
.profileHolder .xchip.hi { border-color: var(--kr) !important; }

/* badges (profile + badge shelf + Community) */
.badgeGrid { gap: 8px; }
.badgeCard, .fbadge { background: #1b1b22 !important; border: 1px solid var(--kr-line) !important; border-radius: 3px !important; box-shadow: 0 3px 0 #0c0c10; transition: transform .1s, border-color .15s; }
.badgeCard:hover, .fbadge:hover { transform: translateY(-2px); border-color: var(--kr) !important; }
.badgeCard.locked, .fbadge.locked, .fbadge.off { filter: grayscale(1); opacity: .45; }
.fbname { text-transform: uppercase; letter-spacing: .06em; font-weight: 800; }
.fbprog { background: #0e0e12 !important; border-radius: 0 !important; } .fbprog > i { background: var(--kr) !important; }

/* Community leaderboard rows: Krunker leaderboard strips
   ONLY .xlbrow / .xlb .xrow — never form .xrow (Admin, Settings, Moderation) */
.xlb { gap: 3px; }
.xlbrow,
.xlb .xrow {
  background: #17171d !important;
  border: 0 !important;
  border-left: 3px solid var(--kr-line) !important;
  border-radius: 0 !important;
}
.xlbrow:nth-child(odd),
.xlb .xrow:nth-child(odd) { background: #1b1b22 !important; }
.xlbrow:hover,
.xlb .xrow:hover { border-left-color: var(--kr) !important; background: #22222b !important; }
.xlbrow:nth-child(1),
.xlb .xrow:nth-child(1) { border-left-color: #ffd23f !important; }
.xlbrow:nth-child(2),
.xlb .xrow:nth-child(2) { border-left-color: #c9ccd3 !important; }
.xlbrow:nth-child(3),
.xlb .xrow:nth-child(3) { border-left-color: #d98a4a !important; }
.xrank { font-weight: 800; color: #8a8a96; }
.xname .clanLink, .xlb .xrow .clanLink, .chatlog .clanLink { font-size: 13px !important; padding: 0 4px; }

/* Form rows: no grey strip / no rank colors — clean fields, white text, a little inset */
.xform .xrow,
.admInsights .xrow,
#insBody .xrow {
  background: transparent !important;
  border: 0 !important;
  border-left: 0 !important;
  border-radius: 0 !important;
  padding: 0 !important;
  gap: 12px;
}
.xform .xrow:hover,
.admInsights .xrow:hover,
#insBody .xrow:hover {
  background: transparent !important;
  border-left-color: transparent !important;
}
.xform label,
.xform .xgrow,
.admInsights .xform label,
#insBody .xform label {
  color: #fff !important;
}
.xform label > span,
.xform .xgrow > span {
  color: #fff !important;
}
/* Label caption above the field stays slightly muted; value text is white */
.xform label {
  gap: 6px;
}
.xform input,
.xform select,
.xform textarea {
  color: #fff !important;
  padding-left: 12px;
  padding-right: 12px;
}

/* small screens */
@media (max-width: 700px) {
  header { padding: 10px 14px; }
  .profilePic, .profilePicEmoji { width: 96px !important; height: 96px !important; }
  .leftTopHolder .profileName, .profileName { font-size: 22px !important; }
}

/* #46 Profile themes */
.profileShell.ptheme-indigo { --profile-accent: #6366f1; box-shadow: 0 0 0 1px #6366f144, 0 8px 28px #6366f122; }
.profileShell.ptheme-rose { --profile-accent: #e11d48; box-shadow: 0 0 0 1px #e11d4844, 0 8px 28px #e11d4822; }
.profileShell.ptheme-forest { --profile-accent: #16a34a; box-shadow: 0 0 0 1px #16a34a44, 0 8px 28px #16a34a22; }
.profileShell.ptheme-sunset { --profile-accent: #ea580c; box-shadow: 0 0 0 1px #ea580c44, 0 8px 28px #ea580c22; }
.profileShell.ptheme-midnight { --profile-accent: #7c3aed; box-shadow: 0 0 0 1px #7c3aed44, 0 8px 28px #7c3aed22; background: linear-gradient(180deg, #0f0a1a 0%, transparent 40%); }
.profileShell[class*="ptheme-"] .profileName { color: var(--profile-accent, inherit); }


/* ========== Full-page login gate (must log in to use the site) ========== */
#siteLoginGate {
  position: fixed; inset: 0; z-index: 10000;
  display: none;
  align-items: center; justify-content: center;
  padding: max(16px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom));
  background: #0a0a0f;
  overflow: auto;
  font-family: Oxanium, Inter, system-ui, "Segoe UI", sans-serif;
}
body.need-login #siteLoginGate { display: flex; }
body.need-login > header,
body.need-login > main,
body.need-login #chat,
body.need-login #chatBubble,
body.need-login .wrap { visibility: hidden !important; pointer-events: none !important; }
body.need-login #siteLoginGate { visibility: visible !important; pointer-events: auto !important; }

.slg-card {
  width: min(420px, 100%);
  background: #12121a;
  border: 1px solid #262633;
  border-radius: 16px;
  padding: 28px 24px 22px;
  box-shadow: 0 20px 60px #000a;
}
.slg-card h1 { margin: 0 0 4px; font-size: 26px; font-weight: 800; letter-spacing: .01em; color: #f1f1f6; }
.slg-card .slg-sub { margin: 0 0 18px; color: #8b8b9e; font-size: 14px; line-height: 1.4; }
.slg-seg { display: flex; gap: 6px; margin-bottom: 14px; }
.slg-seg button {
  flex: 1; height: 38px; border-radius: 10px; border: 1px solid #262633;
  background: #1a1a25; color: #8b8b9e; font: inherit; font-weight: 600; cursor: pointer;
}
.slg-seg button.on { background: #6366f11f; border-color: #6366f166; color: #c7c9ff; }
.slg-card input {
  width: 100%; box-sizing: border-box; height: 44px; margin: 0 0 10px;
  padding: 0 12px; border-radius: 10px; border: 1px solid #262633;
  background: #0c0c12; color: #f1f1f6; font: inherit; font-size: 15px;
}
.slg-card input:focus { outline: none; border-color: #6366f1; }
.slg-card .signonly { display: none; }
.slg-card.signup .signonly { display: block; }
.slg-card .slg-primary {
  width: 100%; height: 44px; margin-top: 4px; border: 0; border-radius: 10px;
  background: #6366f1; color: #fff; font: inherit; font-weight: 700; font-size: 15px; cursor: pointer;
}
.slg-card .slg-primary:hover { background: #7b7df5; }
.slg-card .slg-err { min-height: 1.2em; margin: 10px 0 0; color: #f87171; font-size: 13px; }
.slg-card .slg-note { margin: 14px 0 0; color: #6b6b7a; font-size: 12px; text-align: center; }
#slgTs { margin: 8px 0; min-height: 0; }

/* ========== Mobile scaling / overflow safety ========== */
html {
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
  overflow-x: hidden;
}
body {
  overflow-x: hidden;
  max-width: 100vw;
  padding-left: env(safe-area-inset-left, 0px);
  padding-right: env(safe-area-inset-right, 0px);
}
*, *::before, *::after { box-sizing: border-box; }
.wrap, main, header, .viewbar, .toolbar, .stats, .grid, .sectionhead, .panel {
  max-width: 100%;
  min-width: 0;
}
img, video, canvas, svg { max-width: 100%; height: auto; }

header {
  padding-left: max(12px, env(safe-area-inset-left, 0px)) !important;
  padding-right: max(12px, env(safe-area-inset-right, 0px)) !important;
}

@media (max-width: 900px) {
  header {
    flex-wrap: wrap;
    gap: 8px 10px;
    padding-top: 10px !important;
    padding-bottom: 10px !important;
    align-items: center;
  }
  header .brand { flex: 1 1 auto; min-width: 0; gap: 8px; }
  header .logo { width: 36px; height: 36px; }
  header h1 { font-size: 16px !important; line-height: 1.2; }
  header .sub { display: none; }
  .installbtn, .donate {
    flex: 0 0 auto;
    font-size: 12px !important;
    padding: 7px 10px !important;
    margin: 0 !important;
    max-width: 46vw;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Main nav: horizontal scroll */
  .viewbar, #viewbar {
    display: flex !important;
    flex-wrap: nowrap !important;
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    gap: 6px !important;
    padding: 8px 10px;
    width: 100%;
  }
  .viewbar::-webkit-scrollbar, #viewbar::-webkit-scrollbar { display: none; }
  .viewbar > .viewbtn, #viewbar > .viewbtn {
    flex: 0 0 auto !important;
    white-space: nowrap;
    padding: 8px 12px !important;
    font-size: 12px !important;
  }
  .viewtools { flex: 0 0 auto !important; margin-left: 0 !important; width: auto !important; }
  .cloudstat { font-size: 11px !important; padding: 7px 10px !important; }

  .wrap {
    padding: 12px 10px max(72px, calc(56px + env(safe-area-inset-bottom, 0px))) !important;
  }

  /* Variant / filter chip rows (Location, Progress, etc.) */
  .tabs, .filters, .chiprow, .vartabs, #variantTabs, .dexTabs {
    display: flex;
    flex-wrap: nowrap;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    gap: 8px;
    max-width: 100%;
  }
  .tabs::-webkit-scrollbar, .filters::-webkit-scrollbar { display: none; }

  /* Stats cards: 2×2, no overflow */
  .stats {
    grid-template-columns: 1fr 1fr !important;
    gap: 8px !important;
  }
  .stat {
    padding: 10px !important;
    min-width: 0;
  }
  .stat small {
    font-size: 11px;
    line-height: 1.2;
  }
  .stat strong {
    font-size: 18px !important;
    word-break: break-word;
  }

  /* Toolbar: stack cleanly */
  .toolbar {
    padding: 10px !important;
    gap: 8px !important;
    display: flex;
    flex-wrap: wrap;
  }
  .toolbar input {
    min-width: 0 !important;
    flex: 1 1 100%;
    width: 100%;
  }
  .toolbar select, .toolbar button {
    min-width: 0 !important;
    flex: 1 1 calc(50% - 8px);
  }

  /* CRITICAL: section head was overlapping on phones */
  .sectionhead {
    display: flex !important;
    flex-direction: column !important;
    align-items: stretch !important;
    gap: 10px !important;
    margin: 12px 0 10px !important;
  }
  .sectionhead > b,
  .sectionhead #listTitle {
    font-size: 15px !important;
    line-height: 1.3;
    min-width: 0;
    word-break: break-word;
  }
  .headright {
    display: flex !important;
    flex-wrap: wrap !important;
    align-items: center !important;
    gap: 8px !important;
    width: 100%;
    min-width: 0;
  }
  .gencount {
    flex: 1 1 auto;
    min-width: 0;
    max-width: 100%;
    font-size: 12px !important;
  }
  .gencount #genCountText,
  #genCountText {
    display: block;
    line-height: 1.35;
    white-space: normal !important;
    word-break: break-word;
  }
  .genbar {
    display: block;
    width: 100%;
    max-width: 160px;
    margin-top: 4px;
  }
  .checkall {
    flex: 0 0 auto;
    font-size: 12px !important;
    padding: 8px 10px !important;
  }
  #shown, .sectionhead #shown {
    flex: 1 1 100%;
    font-size: 11px !important;
    color: var(--muted);
    line-height: 1.35;
    white-space: normal !important;
  }

  /* Card grid: 3 equal columns, room for names */
  .grid {
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
    gap: 8px !important;
  }
  .card {
    padding: 8px 6px !important;
    border-radius: 12px !important;
    min-width: 0;
  }
  .cardtop { font-size: 10px; }
  .sprite {
    height: 76px !important;
  }
  .sprite img {
    width: 84px !important;
    height: 76px !important;
    object-fit: contain;
  }
  .pname {
    font-size: 11px !important;
    white-space: normal !important;
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    min-height: 2.5em;
    text-align: center;
  }
  .types { margin: 3px 0 4px; }
  .type { font-size: 8px; padding: 1px 4px; }
  .pill { font-size: 9px; padding: 3px 5px; }

  .fgrid2, .xcols { grid-template-columns: 1fr !important; }
  .lgcard { width: 100% !important; max-width: 100%; }
  .admrow, .admacts { flex-wrap: wrap; }
  .xrow { flex-direction: column; align-items: stretch; }

  #chat { max-width: 100vw !important; }
  #chatBubble { bottom: max(12px, env(safe-area-inset-bottom, 0px)); }
}

@media (max-width: 400px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 8px !important;
  }
  .sprite { height: 92px !important; }
  .sprite img { width: 100px !important; height: 92px !important; }
  .pname { font-size: 12px !important; }
  header h1 { font-size: 15px !important; }
  .installbtn, .donate { max-width: 42vw; font-size: 11px !important; }
  .stat strong { font-size: 16px !important; }
}

@media (max-width: 320px) {
  .grid { gap: 6px !important; }
  .card { padding: 6px 4px !important; }
}

/* chat viewport lock */
@media (min-width: 901px) {
  #chat {
    position: fixed !important;
    top: 0 !important;   /* full height; the header reserves room for it (see suite.css) */
    right: 0 !important;
    bottom: 0 !important;
    transform: none !important;
    height: auto !important;
  }
  #chat.min {
    top: auto !important;
    bottom: 5px !important;
    right: 5px !important;
  }
}
@media (max-width: 900px) {
  #chat {
    position: fixed !important;
    left: 0 !important;
    right: 0 !important;
    bottom: 0 !important;
    top: auto !important;
  }
  #chatBubble {
    position: fixed !important;
    right: 14px !important;
    bottom: max(14px, env(safe-area-inset-bottom, 0px)) !important;
  }
}

.badgeSlot { position: relative; display: inline-flex; }
.badgeSlot.badgeHidden { opacity: .4; }
.badgeVisBtn {
  position: absolute; top: -4px; right: -4px; width: 18px; height: 18px; border-radius: 999px;
  border: 1px solid #333; background: #1a1a22; color: #fff; font-size: 10px; line-height: 1;
  cursor: pointer; padding: 0; display: grid; place-items: center; z-index: 2;
}
.badgeVisBtn:hover { background: #333; }


/* Live presence on Social cards */
.socAvWrap { position: relative; }
.presenceDot {
  position: absolute; right: 2px; bottom: 2px;
  width: 12px; height: 12px; border-radius: 50%;
  background: #22c55e; border: 2px solid #0d0d14;
  box-shadow: 0 0 0 2px rgba(34,197,94,.25);
  z-index: 2;
}
.socCard.isOnline .socAvWrap::after { content: none; }

/* Seasonal banner under tab bar */
.seasonBanner {
  display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  margin: 8px 12px 0; padding: 10px 14px;
  border-radius: 12px; border: 1px solid #2a3544;
  background: linear-gradient(135deg, #141c28, #0e1520 60%);
}
.seasonBanner[data-season=spring] { border-color: #3d5a40; background: linear-gradient(135deg,#15241a,#0e1520); }
.seasonBanner[data-season=summer] { border-color: #5a4a20; background: linear-gradient(135deg,#241c10,#0e1520); }
.seasonBanner[data-season=fall] { border-color: #5a3a20; background: linear-gradient(135deg,#241810,#0e1520); }
.seasonBanner[data-season=winter] { border-color: #2a4058; background: linear-gradient(135deg,#101828,#0e1520); }
.sbIcon { font-size: 22px; }
.sbMain { flex: 1; min-width: 140px; }
.sbMain b { display: block; font-size: 14px; }
.sbMain small { color: #8a96a8; font-size: 12px; }
.sbGoals { display: flex; gap: 8px; flex-wrap: wrap; }
.sbGoal {
  position: relative; min-width: 72px; height: 22px; border-radius: 6px;
  background: #1a2433; overflow: hidden; font-size: 11px;
  display: flex; align-items: center; justify-content: center;
}
.sbGoal i { position: absolute; left: 0; top: 0; bottom: 0; background: #2a6f8f; opacity: .45; }
.sbGoal em { position: relative; z-index: 1; font-style: normal; color: #cfe8f5; font-weight: 600; }
.sbGoal.done i { background: #2f7a4a; opacity: .55; }
.sbGoal.done em { color: #b6f0c8; }

/* Missing-only on background detail bar */
.bgbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.bgmiss {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 13px; font-weight: 600; cursor: pointer;
  padding: 6px 10px; border-radius: 8px; border: 1px solid #2a3544;
  background: #111b27; color: var(--text, #e8e8ef);
}
.bgmiss input { accent-color: #7fe7ff; }

/* Staff announcement bar in chat */
.staffAnnBar {
  display: flex; align-items: flex-start; gap: 8px;
  margin: 8px 10px 4px; padding: 8px 10px;
  border-radius: 10px; border: 1px solid #3a2f1a;
  background: linear-gradient(135deg, #2a2210, #1a1810);
  color: #f5e6c8; font-size: 13px; line-height: 1.35;
}
.staffAnnIco { flex: none; }
.staffAnnTxt { flex: 1; min-width: 0; }
.staffAnnTxt b { color: #f4c96b; margin-right: 4px; }
.staffAnnLink {
  flex: none; font-size: 12px; font-weight: 700;
  color: #7fe7ff; text-decoration: none; padding: 4px 8px;
  border-radius: 6px; border: 1px solid #2a4a5a;
}
.staffAnnX {
  flex: none; background: transparent; border: 0; color: #9a8a6a;
  cursor: pointer; font-size: 14px; padding: 2px 4px;
}
.staffAnnX:hover { color: #fff; }

.clanRoleSelect {
  margin-left: 8px;
  background: #1a2433;
  color: #e8eef6;
  border: 1px solid #2a3a4e;
  border-radius: 6px;
  padding: 2px 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.clanRoleSelect:hover { border-color: #4a6a8a; }
.clanMemRow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.clanMemStats { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.clanLogoWrap, .clanLogoP { display: none !important; }

#seasonBanner, .seasonBanner { display: none !important; height: 0 !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; }


/* ========== Suggestion board ========== */
.sugPanel { border: 1px solid #243044; }
.sugBoard { margin-top: 22px; }
.sughead {
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
  padding-bottom: 12px; margin-bottom: 4px;
  border-bottom: 1px solid #1c2736;
}
.sughead > b { font-size: 15px; letter-spacing: .01em; }
.sugcount {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 22px; height: 22px; padding: 0 7px; border-radius: 999px;
  background: #1a2433; color: #94a3b8; font-size: 12px; font-weight: 700;
}
.sugsort {
  margin-left: auto; display: flex; gap: 2px;
  background: #0c131d; border: 1px solid #1c2736; border-radius: 999px; padding: 3px;
}
.sugsortbtn {
  border: none !important; background: transparent !important;
  border-radius: 999px !important; padding: .32rem .85rem !important;
  font-size: 12px !important; color: #7c8aa0 !important;
}
.sugsortbtn:hover { color: #e2e8f0 !important; }
.sugsortbtn.active {
  background: linear-gradient(180deg, #334155, #1e293b) !important;
  color: #f8fafc !important;
}
.sugList { margin-top: 14px; display: flex; flex-direction: column; gap: 10px; }
.sugcard {
  display: grid;
  grid-template-columns: auto auto 1fr;
  gap: 8px 14px;
  align-items: start;
  padding: 14px 16px;
  border: 1px solid #243044;
  border-radius: 14px;
  background: #0e1622;
  box-shadow: 0 1px 0 rgba(255,255,255,.03) inset;
  transition: border-color .15s ease, box-shadow .15s ease, transform .15s ease;
}
.sugcard:hover { border-color: #2f3f56; transform: translateY(-1px); }
.sugcard[style*="--sc"] { box-shadow: inset 3px 0 0 var(--sc), 0 1px 0 rgba(255,255,255,.03) inset; }
.sugvotes {
  grid-row: 1 / span 2;
  display: flex; flex-direction: column; gap: 6px;
  user-select: none;
}
.sugvote {
  display: flex; flex-direction: column; align-items: center; gap: 2px;
  background: #0c131d; border: 1px solid #243044; border-radius: 10px;
  color: #94a3b8; cursor: pointer; padding: 6px 8px; min-width: 42px;
  transition: border-color .15s ease, background .15s ease, color .15s ease;
}
.sugvote:hover { border-color: #3b4d66; color: #e2e8f0; background: #152033; }
.sugvote .sugarrow { font-size: 11px; line-height: 1; }
.sugvote .sugcount { font-weight: 700; font-size: 13px; line-height: 1; font-variant-numeric: tabular-nums; }
.sugvote .sugcount.up { color: #34d399; }
.sugvote .sugcount.down { color: #f87171; }
.sugvote.up.on { border-color: #34d39966; background: #0f2a22; }
.sugvote.up.on .sugarrow { color: #34d399; }
.sugvote.down.on { border-color: #f8717166; background: #2a1518; }
.sugvote.down.on .sugarrow { color: #f87171; }
.sugav {
  grid-row: 1;
  width: 38px; height: 38px; border-radius: 50%; overflow: hidden;
  background: #1e293b; display: flex; align-items: center; justify-content: center;
  font-weight: 700; font-size: 14px; color: #cbd5e1;
  align-self: start;
  box-shadow: 0 0 0 2px #0e1622, 0 0 0 3px #243044;
}
.sugav img, .sugav video {
  width: 100%; height: 100%; object-fit: cover; display: block;
}
.sugmain {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 2px;
}
.sugtop {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  min-height: 20px;
}
.sugline {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
  font-size: 13px; color: #94a3b8; line-height: 1.2;
}
.sugname { color: #f1f5f9; font-size: 14px; font-weight: 700; }
.sugclan { font-weight: 700; font-size: 12px; }
.sugtime { color: #64748b; font-size: 12px; }
.sugtime::before { content: "·"; margin-right: 6px; color: #3b4d66; }
.sugbody {
  margin: 0;
  padding: 0;
  font-size: 14.5px;
  line-height: 1.5;
  color: #dbe4ef;
  white-space: pre-wrap;
  word-break: break-word;
}
.sugdel { flex-shrink: 0; opacity: .55; transition: opacity .15s ease; }
.sugcard:hover .sugdel { opacity: 1; }
.sugformfoot { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.sugchars { font-size: 12px; color: #64748b; }
