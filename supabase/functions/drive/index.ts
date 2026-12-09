// LKCMedSoc Activities: Drive folders and template copies for an activity.
// The activities site calls this after an activity is created or saved: { aid } with the user's sign-in token.
// { action: "edits", ids } returns when each document was last edited, for the Documents overview.
// It makes the activity's folder in the MedSoc shared drive, copies the templates its checklist needs,
// sets sharing, and writes the links back. Running it again only fills in what is missing.
// Setup (accounts, secrets, folder IDs): activities-site/DRIVE.md
import { createClient } from "npm:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const ROOT_ID = Deno.env.get("DRIVE_ROOT_ID") ?? "";          // the "Activities" folder (or "TEST Activities")
const SA_KEY = Deno.env.get("GOOGLE_SA_KEY") ?? "";           // service account JSON (preferred)
const OAUTH_ID = Deno.env.get("GOOGLE_DRIVE_CLIENT_ID") ?? ""; // fallback: a signed-in account's refresh token
const OAUTH_SECRET = Deno.env.get("GOOGLE_DRIVE_CLIENT_SECRET") ?? "";
const OAUTH_REFRESH = Deno.env.get("GOOGLE_DRIVE_REFRESH_TOKEN") ?? "";
const LINK_ROLE = (Deno.env.get("DRIVE_LINK_ROLE") ?? "writer").toLowerCase(); // writer | reader | none

const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const act = sb.schema("activities");
const rec = sb.schema("records");

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
class Fail extends Error {}

// ---------- Google access token ----------
let cached: { token: string; exp: number } | null = null;

function b64url(bytes: Uint8Array | string): string {
  const s = typeof bytes === "string" ? bytes : String.fromCharCode(...bytes);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function saToken(): Promise<{ token: string; exp: number }> {
  const key = JSON.parse(SA_KEY);
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: key.client_email, scope: "https://www.googleapis.com/auth/drive",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }));
  const pem = String(key.private_key).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", k, new TextEncoder().encode(head + "." + claim)));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: head + "." + claim + "." + b64url(sig) }),
  });
  const j = await r.json();
  if (!r.ok) { console.error("sa token", j); throw new Fail("The Drive connection is not set up correctly (service account)."); }
  return { token: j.access_token, exp: Date.now() + (j.expires_in - 120) * 1000 };
}

async function refreshToken(): Promise<{ token: string; exp: number }> {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", client_id: OAUTH_ID, client_secret: OAUTH_SECRET, refresh_token: OAUTH_REFRESH }),
  });
  const j = await r.json();
  if (!r.ok) { console.error("refresh token", j); throw new Fail("The Drive connection has expired. Ask the webmaster to sign in to Drive again."); }
  return { token: j.access_token, exp: Date.now() + (j.expires_in - 120) * 1000 };
}

async function token(): Promise<string> {
  if (cached && cached.exp > Date.now()) return cached.token;
  if (SA_KEY) cached = await saToken();
  else if (OAUTH_REFRESH) cached = await refreshToken();
  else throw new Fail("Drive is not connected yet.");
  return cached.token;
}

// ---------- Drive REST ----------
const API = "https://www.googleapis.com/drive/v3";
const FOLDER = "application/vnd.google-apps.folder";
const FIELDS = "id,name,mimeType,parents,trashed,webViewLink";

async function drive(method: string, path: string, params: Record<string, string> = {}, body?: unknown): Promise<any> {
  const q = new URLSearchParams({ supportsAllDrives: "true", ...params });
  const r = await fetch(`${API}${path}?${q}`, {
    method,
    headers: { Authorization: `Bearer ${await token()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 204) return null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e: any = new Error(j?.error?.message || `Drive ${r.status}`);
    e.status = r.status; e.reason = j?.error?.errors?.[0]?.reason;
    throw e;
  }
  return j;
}

async function getFile(id: string): Promise<any | null> {
  try { return await drive("GET", `/files/${id}`, { fields: FIELDS }); }
  catch (e: any) { if (e.status === 404) return null; throw e; }
}

const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

async function findChildFolder(parent: string, name: string): Promise<any | null> {
  const r = await drive("GET", "/files", {
    q: `'${parent}' in parents and name = '${q(name)}' and mimeType = '${FOLDER}' and trashed = false`,
    fields: `files(${FIELDS})`, includeItemsFromAllDrives: "true", corpora: "allDrives", pageSize: "5",
  });
  return r.files?.[0] ?? null;
}

async function createFolder(parent: string, name: string): Promise<any> {
  return await drive("POST", "/files", { fields: FIELDS }, { name, mimeType: FOLDER, parents: [parent] });
}

// Adds an editor or a link; never sends an email. Returns a warning instead of failing the whole sync.
async function share(fileId: string, perm: Record<string, unknown>): Promise<string | null> {
  try {
    await drive("POST", `/files/${fileId}/permissions`, { sendNotificationEmail: "false", fields: "id" }, perm);
    return null;
  } catch (e: any) {
    console.error("share", perm, e.message);
    return `Could not share with ${perm.emailAddress || "anyone with the link"}: ${e.message}`;
  }
}

function emails(s: string | null | undefined): string[] {
  return String(s ?? "").split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
}

// ---------- folder levels ----------
// Folder levels above the activity, each with who gets edit access by email.
type Level = { name: string; editors: string[] };

async function levelsFor(a: any): Promise<Level[]> {
  const { data: b } = await rec.from("bodies").select("id,name,level,parent_committee,contact_email").eq("id", a.body_id).maybeSingle();
  if (!b) throw new Fail("This activity's body was not found.");
  const lvl = String(b.level || "").toLowerCase();
  const own = emails(b.contact_email);
  if (lvl === "committee") return [{ name: b.name, editors: own }, { name: a.ay, editors: [] }];
  if (lvl === "cca/project" || lvl === "student group") {
    let parentEditors: string[] = [];
    if (b.parent_committee && b.parent_committee !== "N/A") {
      const { data: p } = await rec.from("bodies").select("contact_email").eq("name", b.parent_committee).maybeSingle();
      parentEditors = emails(p?.contact_email);
    }
    return [{ name: b.parent_committee && b.parent_committee !== "N/A" ? b.parent_committee : "Other student groups", editors: parentEditors },
            { name: b.name, editors: own }, { name: a.ay, editors: [] }];
  }
  if (lvl === "house") return [{ name: "Houses", editors: [] }, { name: b.name, editors: own }, { name: a.ay, editors: [] }];
  if (lvl === "year") return [{ name: "Years", editors: [] }, { name: b.name, editors: own }, { name: a.ay, editors: [] }];
  if (lvl === "exco") return [{ name: "ExCo", editors: [] }, { name: a.ay, editors: [] }];
  return [{ name: "Other", editors: [] }, { name: b.name, editors: own }, { name: a.ay, editors: [] }];
}

// Makes (or finds) each level folder under the root. Cached by path so the same folder is reused.
async function ensureLevels(levels: Level[], warn: string[]): Promise<{ id: string; path: string }> {
  let parent = ROOT_ID, path: string[] = [];
  for (const L of levels) {
    path = [...path, L.name];
    const key = ROOT_ID + ":" + JSON.stringify(path);
    const { data: hit } = await act.from("drive_folders").select("folder_id").eq("path", key).maybeSingle();
    let id: string | null = null;
    if (hit) {
      const f = await getFile(hit.folder_id);
      if (f && !f.trashed) id = f.id;
    }
    if (!id) {
      const found = await findChildFolder(parent, L.name);
      const made = found ?? await createFolder(parent, L.name);
      id = made.id as string;
      await act.from("drive_folders").upsert({ path: key, folder_id: id });
      for (const e of L.editors) { const w = await share(id, { type: "user", role: "writer", emailAddress: e }); if (w) warn.push(w); }
    }
    parent = id;
  }
  return { id: parent, path: path.join(" / ") };
}

// ExCo can edit everything: their accounts are editors of the root folder. Adds anyone missing, removes no one.
// Who counts comes from Records (records.exco_emails): the ExCo body's contact emails plus the people on the ExCo team now and their alternate emails.
async function ensureExco(warn: string[]) {
  const { data: list, error } = await rec.rpc("exco_emails");
  if (error) { console.error("exco emails", error); warn.push("Could not read the ExCo list from Records."); return; }
  const want = new Set<string>((list ?? []).map((e: string) => String(e).toLowerCase()));
  if (!want.size) return;
  const have = new Set<string>();
  let pageToken = "";
  do {
    const r = await drive("GET", `/files/${ROOT_ID}/permissions`, { fields: "nextPageToken,permissions(emailAddress,role)", pageSize: "100", ...(pageToken ? { pageToken } : {}) });
    (r.permissions ?? []).forEach((p: any) => { if (p.emailAddress) have.add(String(p.emailAddress).toLowerCase()); });
    pageToken = r.nextPageToken ?? "";
  } while (pageToken);
  for (const e of want) if (!have.has(e)) { const w = await share(ROOT_ID, { type: "user", role: "writer", emailAddress: e }); if (w) warn.push(w); }
}

// ---------- the sync ----------
const MIME: Record<string, string> = {
  document: "application/vnd.google-apps.document",
  spreadsheet: "application/vnd.google-apps.spreadsheet",
  presentation: "application/vnd.google-apps.presentation",
};
const SITE_URL = (Deno.env.get("SITE_URL") ?? "https://activities.lkcmedsoc.com").replace(/\/$/, "");

async function copyTemplate(t: any, name: string, folder: string): Promise<any> {
  const body: any = { name, parents: [folder] };
  if (t.convert_to && MIME[t.convert_to]) {
    try { return await drive("POST", `/files/${t.file_id}/copy`, { fields: FIELDS }, { ...body, mimeType: MIME[t.convert_to] }); }
    catch (e: any) { console.error("convert copy failed, copying as is", t.doc_code, e.message); }
  }
  return await drive("POST", `/files/${t.file_id}/copy`, { fields: FIELDS }, body);
}

function safeName(s: string): string { return String(s || "Untitled").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 200) || "Untitled"; }

// The term number goes up each academic year: AY24/25 was the 12th MedSoc, so AY26/27 is the 14th.
function termName(ay: string): string {
  const m = /^AY(\d{2})\//.exec(ay || "");
  if (!m) return "";
  const n = 2000 + Number(m[1]) - 2012;
  const suf = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as any)[n % 10] ?? "th";
  return `${n}${suf}`;
}

function fmtDate(d: string | null): string {
  if (!d) return "";
  return new Date(d + "T00:00:00+08:00").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" });
}
function fmtTime(t: string | null): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

// What the {{...}} placeholders in the templates are replaced with.
function placeholders(a: any, b: any, folderUrl: string): Record<string, string> {
  const dates = a.start_date
    ? fmtDate(a.start_date) + (a.end_date && a.end_date !== a.start_date ? " to " + fmtDate(a.end_date) : "") +
      (a.start_time ? ", " + fmtTime(a.start_time) + (a.end_time ? " to " + fmtTime(a.end_time) : "") : "")
    : (a.when_text || "To be confirmed");
  const committee = b?.parent_committee && b.parent_committee !== "N/A" ? b.parent_committee : "";
  return {
    TERM: termName(a.ay),
    AY: a.ay ?? "",
    BODY: b?.name ?? "",
    COMMITTEE_SUFFIX: committee ? ` (${committee})` : "",
    ACTIVITY: a.title ?? "",
    KIND: a.kind ?? "",
    DATES: dates,
    VENUE: a.venue || "To be confirmed",
    AUDIENCE: [a.audience === "Open" ? "Open to all" : a.audience, a.participants_text || (a.expected_pax ? `about ${a.expected_pax} people` : "")].filter(Boolean).join(", ") || "",
    FOLDER_LINK: folderUrl,
    SITE_LINK: `${SITE_URL}/#/a/${a.id}`,
  };
}

// Fills the placeholders in a fresh copy. Needs the Docs and Sheets APIs switched on; a failure only adds a warning.
async function fill(f: any, vals: Record<string, string>): Promise<string | null> {
  const pairs = Object.entries(vals);
  let url = "", body: any;
  if (f.mimeType === MIME.document) {
    url = `https://docs.googleapis.com/v1/documents/${f.id}:batchUpdate`;
    body = { requests: pairs.map(([k, v]) => ({ replaceAllText: { containsText: { text: `{{${k}}}`, matchCase: true }, replaceText: v } })) };
  } else if (f.mimeType === MIME.spreadsheet) {
    url = `https://sheets.googleapis.com/v4/spreadsheets/${f.id}:batchUpdate`;
    body = { requests: pairs.map(([k, v]) => ({ findReplace: { find: `{{${k}}}`, replacement: v, allSheets: true, matchCase: true } })) };
  } else return null;   // Word files and others are copied as they are
  const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (r.ok) return null;
  const j = await r.json().catch(() => ({}));
  console.error("fill", f.id, j);
  return `Copied "${f.name}" but could not fill in its details (${j?.error?.message ?? r.status}). Is the ${f.mimeType === MIME.document ? "Docs" : "Sheets"} API switched on?`;
}

async function sync(aid: string) {
  const warn: string[] = [];
  const { data: a } = await act.from("activities").select("*").eq("id", aid).maybeSingle();
  if (!a) throw new Fail("Activity not found.");
  if (a.status === "Cancelled") return { skipped: "cancelled" };
  const { data: b } = await rec.from("bodies").select("name,parent_committee").eq("id", a.body_id).maybeSingle();

  const levels = await levelsFor(a);
  const parent = await ensureLevels(levels, warn);
  await ensureExco(warn);

  // the activity's own folder: reuse, rename or move it if the title, body or year changed
  const title = safeName(a.title);
  let folder = a.drive_folder_id ? await getFile(a.drive_folder_id) : null;
  if (folder && folder.trashed) folder = null;
  if (folder) {
    const patch: any = {}, params: Record<string, string> = { fields: FIELDS };
    if (folder.name !== title) patch.name = title;
    if (!(folder.parents ?? []).includes(parent.id)) { params.addParents = parent.id; params.removeParents = (folder.parents ?? []).join(","); }
    if (patch.name || params.addParents) folder = await drive("PATCH", `/files/${folder.id}`, params, patch);
  } else {
    folder = await createFolder(parent.id, title);
    if (LINK_ROLE === "writer" || LINK_ROLE === "reader") {
      const w = await share(folder.id, { type: "anyone", role: LINK_ROLE, allowFileDiscovery: false });
      if (w) warn.push(w);
    }
  }
  if (a.drive_folder_id !== folder.id || a.drive_folder_url !== folder.webViewLink) {
    const { error } = await act.from("activities").update({ drive_folder_id: folder.id, drive_folder_url: folder.webViewLink }).eq("id", aid);
    if (error) throw error;
  }

  // Copies of the templates this activity's checklist needs, all made now (closing ones too).
  // Several checklist items can share one template (B1 and B4 are both in the closing report): one copy, shared.
  const [{ data: items }, { data: tpls }] = await Promise.all([
    act.from("checklist_items").select("doc_code,doc_url,drive_file_id").eq("activity_id", aid),
    act.from("drive_templates").select("*"),
  ]);
  const tpl = new Map((tpls ?? []).map((t: any) => [t.doc_code, t]));
  const byTemplate = new Map<string, { id: string; url: string }>();   // template file -> this activity's copy
  for (const it of items ?? []) {
    const t: any = tpl.get(it.doc_code);
    if (t && it.drive_file_id && it.doc_url) byTemplate.set(t.file_id, { id: it.drive_file_id, url: it.doc_url });
  }
  const vals = placeholders(a, b, folder.webViewLink);
  const copied: string[] = [];
  for (const it of items ?? []) {
    const t: any = tpl.get(it.doc_code);
    if (!t || it.drive_file_id || it.doc_url) continue;
    let made = false, f = byTemplate.get(t.file_id) as any;
    if (!f) {
      const name = `${t.copy_title || it.doc_code} - ${title}`;
      try { f = await copyTemplate(t, name, folder.id); made = true; }
      catch (e: any) { warn.push(`Could not copy the ${it.doc_code} template: ${e.message}`); continue; }
      const w = await fill(f, vals); if (w) warn.push(w);
      f = { id: f.id, url: f.webViewLink };
    }
    const { data: upd, error } = await act.from("checklist_items").update({ drive_file_id: f.id, doc_url: f.url })
      .eq("activity_id", aid).eq("doc_code", it.doc_code).is("drive_file_id", null).is("doc_url", null).select("doc_code");
    if (error || !upd?.length) {   // someone else filled it in meanwhile: bin our copy
      if (made) await drive("PATCH", `/files/${f.id}`, {}, { trashed: true }).catch(() => {});
      continue;
    }
    byTemplate.set(t.file_id, f);
    copied.push(it.doc_code);
  }

  await act.from("drive_sync").upsert({
    activity_id: aid, synced_at: new Date().toISOString(), error: warn.length ? warn.join("\n") : null, folder_path: parent.path + " / " + title,
  });
  return { folder_url: folder.webViewLink, path: parent.path + " / " + title, copied, warnings: warn };
}

// ---------- last edited: for the Documents overview ----------
// Lists every file in the shared drive once a minute (cheap: one or a few calls) and answers for the files this user can see.
const DRIVE_ID = Deno.env.get("DRIVE_ID") ?? "";
let editsCache: { at: number; map: Map<string, any> } | null = null;
async function allEdits(): Promise<Map<string, any>> {
  if (editsCache && Date.now() - editsCache.at < 60_000) return editsCache.map;
  const map = new Map<string, any>();
  let pageToken = "";
  do {
    const r = await drive("GET", "/files", {
      corpora: "drive", driveId: DRIVE_ID, includeItemsFromAllDrives: "true", pageSize: "1000",
      q: `mimeType != '${FOLDER}' and trashed = false`,
      fields: "nextPageToken,files(id,modifiedTime,createdTime,lastModifyingUser(displayName))",
      ...(pageToken ? { pageToken } : {}),
    });
    for (const f of r.files ?? []) map.set(f.id, { modified: f.modifiedTime, created: f.createdTime, by: f.lastModifyingUser?.displayName ?? null });
    pageToken = r.nextPageToken ?? "";
  } while (pageToken);
  editsCache = { at: Date.now(), map };
  return map;
}

async function edits(asUser: any, ids: string[]) {
  if (!DRIVE_ID) throw new Fail("Drive is not connected yet.");
  ids = Array.from(new Set(ids.filter((x) => /^[\w-]{10,}$/.test(x)))).slice(0, 2000);
  if (!ids.length) return {};
  // only files on checklist items this user may see (the usual row rules)
  const allowed = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await asUser.schema("activities").from("checklist_items").select("drive_file_id").in("drive_file_id", ids.slice(i, i + 200));
    (data ?? []).forEach((r: any) => allowed.add(r.drive_file_id));
  }
  const map = await allEdits(), out: Record<string, any> = {};
  for (const id of allowed) if (map.has(id)) out[id] = map.get(id);
  return out;
}

// ---------- claims: files into the activity's folder, and the Treasurer's sheet ----------
async function childFolder(parent: string, name: string): Promise<string> {
  const f = await findChildFolder(parent, name);
  return (f ?? await createFolder(parent, name)).id;
}

async function uploadClaimFile(asUser: any, email: string, b: any) {
  const aid = String(b.aid ?? "");
  const { data: ok } = await asUser.schema("activities").rpc("can_see_activity", { aid });
  if (!ok) throw new Fail("You can't add files to this activity.");
  const kind = b.kind === "LOA" ? "LOA" : "Receipts";
  const bytes = Uint8Array.from(atob(String(b.data ?? "")), (c) => c.charCodeAt(0));
  if (!bytes.length) throw new Fail("The file is empty.");
  if (bytes.length > 8 * 1024 * 1024) throw new Fail("That file is over 8 MB. Compress it or split it, then try again.");
  const mime = /^(application\/pdf|image\/[\w.+-]+)$/.test(String(b.mime)) ? String(b.mime) : "application/pdf";
  let { data: a } = await act.from("activities").select("id,drive_folder_id").eq("id", aid).maybeSingle();
  if (!a?.drive_folder_id) { await sync(aid); ({ data: a } = await act.from("activities").select("id,drive_folder_id").eq("id", aid).maybeSingle()); }
  if (!a?.drive_folder_id) throw new Fail("This activity has no Drive folder yet.");
  const folder = await childFolder(a.drive_folder_id, "Claims");
  const today = new Date().toISOString().slice(0, 10);
  const name = `${today} ${kind} - ${email.split("@")[0]} - ${safeName(String(b.name ?? "file"))}`.slice(0, 200);
  const boundary = "lkc" + crypto.randomUUID();
  const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [folder] })}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`;
  const tail = `\r\n--${boundary}--`;
  const h = new TextEncoder().encode(head), t = new TextEncoder().encode(tail);
  const body = new Uint8Array(h.length + bytes.length + t.length);
  body.set(h, 0); body.set(bytes, h.length); body.set(t, h.length + bytes.length);
  const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink", {
    method: "POST", headers: { Authorization: `Bearer ${await token()}`, "Content-Type": `multipart/related; boundary=${boundary}` }, body,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("upload", j); throw new Fail("Could not save the file to Drive: " + (j?.error?.message ?? r.status)); }
  return { id: j.id, url: j.webViewLink };
}

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
async function sheetsCall(method: string, url: string, body?: unknown) {
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("sheets", j); throw new Fail("Could not update the claims sheet: " + (j?.error?.message ?? r.status) + ". Is the Sheets API switched on?"); }
  return j;
}

/** Rewrites "<AY> Claims (from the site)" in the shared drive's Finance folder. The Treasurer pulls it in with IMPORTRANGE. */
async function claimsSheet(ay: string) {
  if (!/^AY\d{2}\/\d{2}$/.test(ay)) throw new Fail("Bad year.");
  if (!DRIVE_ID) throw new Fail("Drive is not connected yet.");
  const finance = await childFolder(DRIVE_ID, "Finance");
  const title = `${ay} Claims (from the site)`;
  const found = await drive("GET", "/files", { q: `'${finance}' in parents and name = '${q(title)}' and mimeType = '${MIME.spreadsheet}' and trashed = false`, fields: "files(id)", corpora: "drive", driveId: DRIVE_ID, includeItemsFromAllDrives: "true" });
  const id = found.files?.[0]?.id ?? (await drive("POST", "/files", { fields: "id" }, { name: title, mimeType: MIME.spreadsheet, parents: [finance] })).id;

  const { data: acts } = await act.from("activities").select("id,title,body_id,start_date").eq("ay", ay);
  const ids = (acts ?? []).map((x: any) => x.id);
  const { data: bodies } = await rec.from("bodies").select("id,name,parent_committee");
  const byBody = new Map((bodies ?? []).map((x: any) => [x.id, x]));
  const byAct = new Map((acts ?? []).map((x: any) => [x.id, x]));
  const claims: any[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await act.from("claims").select("*").in("activity_id", ids.slice(i, i + 200));
    claims.push(...(data ?? []));
  }
  claims.sort((x, y) => String(x.created_at).localeCompare(String(y.created_at)));
  const link = (f: string | null) => (f ? `https://drive.google.com/open?id=${f}` : "");
  const values = [["Submitted", "Claimant", "Email", "Committee", "Body", "Activity", "Activity date", "Amount", "Paid from", "Status", "Treasurer's note", "LOA", "Receipts", "Claim ID"]];
  for (const c of claims) {
    const a: any = byAct.get(c.activity_id), b: any = byBody.get(a?.body_id);
    const committee = b?.parent_committee && b.parent_committee !== "N/A" ? b.parent_committee : b?.name ?? "";
    values.push([String(c.created_at).slice(0, 10), c.claimant_name ?? "", c.claimant_email, committee, b?.name ?? "", a?.title ?? "", a?.start_date ?? "",
      Number(c.amount), c.source, c.status, c.treasurer_note ?? "", link(c.loa_file_id), link(c.receipts_file_id), c.id] as any);
  }
  await sheetsCall("POST", `${SHEETS}/${id}/values/A:N:clear`, {});
  await sheetsCall("PUT", `${SHEETS}/${id}/values/A1?valueInputOption=RAW`, { values });
  return { sheet_id: id, rows: claims.length };
}

// ---------- search inside the documents ----------
async function search(asUser: any, isExco: boolean, text: string) {
  if (!DRIVE_ID) throw new Fail("Drive is not connected yet.");
  const words = text.trim().slice(0, 100);
  if (words.length < 2) return [];
  const r = await drive("GET", "/files", {
    corpora: "drive", driveId: DRIVE_ID, includeItemsFromAllDrives: "true", pageSize: "50",
    q: `fullText contains '${q(words)}' and mimeType != '${FOLDER}' and trashed = false`,
    fields: "files(id,name,webViewLink,modifiedTime,parents)",
  });
  const files: any[] = r.files ?? [];
  // which activity each file belongs to: its folder, or the Claims folder inside it
  const parents = Array.from(new Set(files.flatMap((f) => f.parents ?? [])));
  const { data: direct } = parents.length ? await act.from("activities").select("id,title,ay,drive_folder_id").in("drive_folder_id", parents) : { data: [] };
  const byFolder = new Map((direct ?? []).map((a: any) => [a.drive_folder_id, a]));
  const { data: items } = files.length ? await act.from("checklist_items").select("activity_id,drive_file_id").in("drive_file_id", files.map((f) => f.id)) : { data: [] };
  const byFile = new Map((items ?? []).map((i: any) => [i.drive_file_id, i.activity_id]));
  // what this person may see (row rules)
  const actIds = Array.from(new Set([...(direct ?? []).map((a: any) => a.id), ...byFile.values()]));
  const { data: visible } = actIds.length ? await asUser.schema("activities").from("activities").select("id,title,ay").in("id", actIds) : { data: [] };
  const seen = new Map((visible ?? []).map((a: any) => [a.id, a]));
  const out = [];
  for (const f of files) {
    const aid = byFile.get(f.id) ?? byFolder.get((f.parents ?? [])[0])?.id ?? null;
    const a: any = aid ? seen.get(aid) : null;
    if (!a && !isExco) continue;   // files outside activities (Finance, Meetings…) only for ExCo
    out.push({ id: f.id, name: f.name, url: f.webViewLink, modified: f.modifiedTime, activity_id: a?.id ?? null, activity: a?.title ?? null, ay: a?.ay ?? null });
  }
  return out;
}

// ---------- Gazette: the closing report's write-up becomes a draft post ----------
async function writeup(aid: string, email: string, name: string | null) {
  const { data: a } = await act.from("activities").select("id,title,ay,body_id").eq("id", aid).maybeSingle();
  if (!a) throw new Fail("Activity not found.");
  const { data: existing } = await act.from("posts").select("id").eq("activity_id", aid).limit(1);
  if (existing?.length) throw new Fail("This activity already has a Gazette post.");
  const { data: item } = await act.from("checklist_items").select("drive_file_id").eq("activity_id", aid).eq("doc_code", "B1").maybeSingle();
  if (!item?.drive_file_id) throw new Fail("There's no closing report in Drive for this activity.");
  const r = await fetch(`${API}/files/${item.drive_file_id}/export?mimeType=text/plain&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${await token()}` } });
  if (!r.ok) throw new Fail("Could not read the closing report.");
  const text = (await r.text()).replace(/\r/g, "");
  const grab = (from: RegExp, to: RegExp) => { const i = text.search(from); if (i < 0) return ""; const rest = text.slice(i).replace(from, ""); const j = rest.search(to); return (j < 0 ? rest : rest.slice(0, j)).trim(); };
  const clean = (t: string) => t.split("\n").map((l) => l.trim()).filter((l) => l && !/^(About \d+ words|For the Gazette and MedSoc's channels)/i.test(l)).join("\n\n");
  const body = clean(grab(/2\.\s*Write-up[^\n]*\n/i, /\n\s*3\.\s*Photos/i));
  const summary = clean(grab(/1\.\s*Summary for the School's bulletin[^\n]*\n/i, /\n\s*2\.\s*Write-up/i));
  const words = body.split(/\s+/).filter(Boolean).length;
  if (words < 20) throw new Fail("The write-up section of the closing report is still empty or very short.");
  const { data: post, error } = await act.from("posts").insert({
    activity_id: aid, body_id: a.body_id, ay: a.ay, category: "Activities", title: a.title, summary: summary || null, body_md: body,
    author_email: email, author_name: name, status: "Submitted", submitted_at: new Date().toISOString(),
  }).select("id").single();
  if (error) { console.error("post", error); throw new Fail("Could not make the Gazette draft: " + error.message); }
  return { post_id: post.id, words };
}

// ---------- entry ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ error: "Bad request." }, 405);
  let aid = "";
  try {
    const body = await req.json().catch(() => ({}));
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u, error: ue } = await sb.auth.getUser(jwt);
    if (ue || !u?.user?.email) return reply({ error: "Please sign in again." }, 401);
    const asUser = createClient(SB_URL, SB_ANON, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${jwt}` } } });

    const email = String(u.user.email).toLowerCase();
    const isExco = !!(await asUser.schema("activities").rpc("is_exco")).data;
    if (body?.action === "edits") return reply({ data: await edits(asUser, Array.isArray(body.ids) ? body.ids.map(String) : []) });
    if (body?.action === "search") return reply({ data: await search(asUser, isExco, String(body.q ?? "")) });
    if (body?.action === "upload") return reply({ data: await uploadClaimFile(asUser, email, body) });
    if (body?.action === "claims_sheet") return reply({ data: await claimsSheet(String(body.ay ?? "")) });
    if (body?.action === "writeup") {
      if (!isExco) return reply({ error: "Only ExCo can make Gazette drafts." }, 403);
      const { data: who } = await asUser.schema("records").rpc("whoami");
      return reply({ data: await writeup(String(body.aid ?? ""), email, (who as any)?.name ?? null) });
    }

    aid = String(body?.aid ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(aid)) return reply({ error: "Bad request." }, 400);
    if (!ROOT_ID) throw new Fail("Drive is not connected yet.");
    // may they work on this activity? (the same rule as the rest of the site)
    const { data: ok, error: pe } = await asUser.schema("activities").rpc("can_work_activity", { aid });
    if (pe) { console.error("can_work_activity", pe); throw new Fail("Could not check your access. Please try again."); }
    if (!ok) return reply({ error: "You can't set up Drive for this activity." }, 403);

    return reply({ data: await sync(aid) });
  } catch (e: any) {
    const msg = e instanceof Fail ? e.message : `Drive sync failed: ${e?.message ?? e}`;
    console.error(e);
    if (aid) await act.from("drive_sync").upsert({ activity_id: aid, error: msg, synced_at: new Date().toISOString() }).then(() => {}, () => {});
    return reply({ error: msg }, 200);
  }
});
