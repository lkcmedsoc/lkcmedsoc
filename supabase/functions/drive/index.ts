// LKCMedSoc Activities: Drive folders and template copies for an activity.
// Everything lives in lkcmedsoc@gmail.com's own My Drive: this function signs in as that account (a refresh token),
// so MedSoc owns every folder and copy the site makes. The folder is the record: the site lists what is in it.
//
// Calls (POST, with the user's sign-in token):
//   { aid }                         make or update the activity's folder, copy the templates it lacks, share, save the links
//   { action: "folder_files", aid } the files in the activity's folder and subfolders (name, link, type, edited, by whom, ours)
//   { action: "folder_edits", ids } latest edit per activity folder, for the Documents overview (ids = activity ids)
//   { action: "remap_templates" }   ExCo: point activities.drive_templates at the copies in DRIVE_TEMPLATES_ID, by file name
//   { action: "search", q }         search inside the documents
//   { action: "writeup", aid, file_id? }  ExCo: the closing report's write-up becomes a Gazette draft
// Setup (accounts, secrets, folder IDs): activities-site/DRIVE.md
import { createClient } from "npm:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const ROOT_ID = Deno.env.get("DRIVE_ROOT_ID") ?? "";           // the "Activities" folder (or "TEST Activities") in our My Drive
const TEMPLATES_ID = Deno.env.get("DRIVE_TEMPLATES_ID") ?? ""; // the Templates folder in our My Drive
const OAUTH_ID = Deno.env.get("GOOGLE_DRIVE_CLIENT_ID") ?? "";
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

// ---------- Google access token (lkcmedsoc@gmail.com's refresh token) ----------
let cached: { token: string; exp: number } | null = null;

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
  if (!OAUTH_REFRESH || !OAUTH_ID || !OAUTH_SECRET) throw new Fail("Drive is not connected yet.");
  cached = await refreshToken();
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
    fields: `files(${FIELDS})`, pageSize: "5",
  });
  return r.files?.[0] ?? null;
}

async function createFolder(parent: string, name: string): Promise<any> {
  const f = await drive("POST", "/files", { fields: FIELDS }, { name, mimeType: FOLDER, parents: [parent] });
  await lockSharing(f.id);
  return f;
}

// Only our account controls who has access: editors cannot re-share. (My Drive files and folders only.)
async function lockSharing(id: string): Promise<void> {
  try { await drive("PATCH", `/files/${id}`, { fields: "id" }, { writersCanShare: false }); }
  catch (e: any) { console.error("writersCanShare", id, e.message); }
}

// Every file under a folder (subfolders included), breadth first. Folders themselves are not returned.
async function listTree(root: string, fields: string, maxFiles = 500): Promise<any[]> {
  const out: any[] = [];
  let level = [{ id: root, path: "" }];
  for (let depth = 0; depth < 4 && level.length && out.length < maxFiles; depth++) {
    const next: { id: string; path: string }[] = [];
    for (const f of level) {
      let pageToken = "";
      do {
        const r = await drive("GET", "/files", {
          q: `'${f.id}' in parents and trashed = false`, pageSize: "200", orderBy: "name",
          fields: `nextPageToken,files(${fields},mimeType,name)`, ...(pageToken ? { pageToken } : {}),
        });
        for (const x of r.files ?? []) {
          if (x.mimeType === FOLDER) next.push({ id: x.id, path: (f.path ? f.path + " / " : "") + x.name });
          else out.push({ ...x, folder: f.path });
        }
        pageToken = r.nextPageToken ?? "";
      } while (pageToken && out.length < maxFiles);
    }
    level = next;
  }
  return out;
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

// Makes (or finds) each level folder under the root. A folder with the same name under the same parent is reused.
async function ensureLevels(levels: Level[], warn: string[]): Promise<{ id: string; path: string }> {
  let parent = ROOT_ID, path: string[] = [];
  for (const L of levels) {
    path = [...path, L.name];
    let f = await findChildFolder(parent, L.name);
    if (!f) {
      f = await createFolder(parent, L.name);
      for (const e of L.editors) { const w = await share(f.id, { type: "user", role: "writer", emailAddress: e }); if (w) warn.push(w); }
    }
    parent = f.id as string;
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
  let f: any = null;
  if (t.convert_to && MIME[t.convert_to]) {
    try { f = await drive("POST", `/files/${t.file_id}/copy`, { fields: FIELDS }, { ...body, mimeType: MIME[t.convert_to] }); }
    catch (e: any) { console.error("convert copy failed, copying as is", t.doc_code, e.message); }
  }
  if (!f) f = await drive("POST", `/files/${t.file_id}/copy`, { fields: FIELDS }, body);
  await lockSharing(f.id);
  return f;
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
    AUDIENCE: "",   // the audience columns were removed; the placeholder is filled with nothing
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

// The documents every activity gets a copy of. Others (risk assessment, visitor lists...) can be added by hand in Drive.
const STANDARD_DOCS = ["A1", "A2", "B1", "B2", "B4"];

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
    await lockSharing(folder.id);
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

  // Copies of the templates this activity needs, unless a file with that name is already in its folder (so running again is harmless).
  // Several document codes can share one template file (B1 and B4 are both the closing report): one copy.
  const { data: tpls } = await act.from("drive_templates").select("*");
  const tpl = new Map((tpls ?? []).map((t: any) => [t.doc_code, t]));
  const want = STANDARD_DOCS.filter((c) => tpl.has(c));
  const have = new Set<string>();
  let pageToken = "";
  do {
    const r = await drive("GET", "/files", { q: `'${folder.id}' in parents and trashed = false`, pageSize: "200", fields: "nextPageToken,files(name)", ...(pageToken ? { pageToken } : {}) });
    (r.files ?? []).forEach((f: any) => have.add(String(f.name).toLowerCase()));
    pageToken = r.nextPageToken ?? "";
  } while (pageToken);
  const vals = placeholders(a, b, folder.webViewLink);
  const copied: string[] = [], done = new Set<string>();
  for (const code of want) {
    const t: any = tpl.get(code);
    if (done.has(t.file_id)) continue;
    done.add(t.file_id);
    const name = `${t.copy_title || code} - ${title}`;
    if (have.has(name.toLowerCase())) continue;
    let f: any;
    try { f = await copyTemplate(t, name, folder.id); }
    catch (e: any) { warn.push(`Could not copy the ${code} template: ${e.message}. Run "Re-link templates" on the Documents page if the template folder was moved.`); continue; }
    const w = await fill(f, vals); if (w) warn.push(w);
    copied.push(name);
  }

  await act.from("drive_sync").upsert({
    activity_id: aid, synced_at: new Date().toISOString(), error: warn.length ? warn.join("\n") : null, folder_path: parent.path + " / " + title,
  });
  return { folder_url: folder.webViewLink, path: parent.path + " / " + title, copied, warnings: warn };
}

// ---------- the files in an activity's folder ----------
// The folder is the record. Lists it (subfolders too). `ours` = owned by our account; anything else was added by a person and is theirs.
async function folderFiles(asUser: any, aid: string) {
  if (!/^[0-9a-f-]{36}$/i.test(aid)) throw new Fail("Bad request.");
  const { data: a } = await asUser.schema("activities").from("activities").select("id,drive_folder_id,drive_folder_url").eq("id", aid).maybeSingle();   // the usual row rules: only what this person can see
  if (!a) throw new Fail("Activity not found.");
  if (!a.drive_folder_id) return { folder_url: null, files: [] };
  let files: any[];
  try { files = await listTree(a.drive_folder_id, "id,webViewLink,modifiedTime,createdTime,lastModifyingUser(displayName),owners(me,emailAddress)"); }
  catch (e: any) { if (e.status === 404) return { folder_url: a.drive_folder_url, files: [], missing: true }; throw e; }
  return {
    folder_url: a.drive_folder_url,
    files: files.map((f) => ({
      id: f.id, name: f.name, url: f.webViewLink, type: f.mimeType, modified: f.modifiedTime, created: f.createdTime,
      by: f.lastModifyingUser?.displayName ?? null, folder: f.folder || "",
      ours: (f.owners ?? []).some((o: any) => o.me === true),
    })).sort((x, y) => String(y.modified).localeCompare(String(x.modified))),
  };
}

// ---------- last edited, per activity folder: for the Documents overview ----------
async function folderEdits(asUser: any, ids: string[]) {
  ids = Array.from(new Set(ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)))).slice(0, 1000);
  const out: Record<string, any> = {};
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await asUser.schema("activities").from("activities").select("id,drive_folder_id").in("id", ids.slice(i, i + 200)).not("drive_folder_id", "is", null);   // only activities this person can see
    const rows: any[] = data ?? [];
    for (let k = 0; k < rows.length; k += 20) {
      const batch = rows.slice(k, k + 20), byFolder = new Map(batch.map((r) => [r.drive_folder_id, r.id]));
      let pageToken = "", pages = 0;
      do {
        const r = await drive("GET", "/files", {
          q: "(" + batch.map((x) => `'${x.drive_folder_id}' in parents`).join(" or ") + `) and mimeType != '${FOLDER}' and trashed = false`,
          orderBy: "modifiedTime desc", pageSize: "200",
          fields: "nextPageToken,files(name,modifiedTime,parents,lastModifyingUser(displayName))", ...(pageToken ? { pageToken } : {}),
        });
        for (const f of r.files ?? []) {
          const aid = byFolder.get((f.parents ?? [])[0]) as string | undefined;
          if (aid && !out[aid]) out[aid] = { modified: f.modifiedTime, by: f.lastModifyingUser?.displayName ?? null, name: f.name };   // newest first: the first seen is the latest
        }
        pageToken = r.nextPageToken ?? "";
      } while (pageToken && ++pages < 5);
    }
  }
  return out;
}

// ---------- Re-link templates (ExCo) ----------
// After the Templates folder is copied into our Drive, the template file IDs in activities.drive_templates are stale.
// Match each row to a file in DRIVE_TEMPLATES_ID by name: the part of drive_templates.note after the last "/" and before a ":", then copy_title.
const norm = (s: string) => String(s || "").toLowerCase().replace(/\.(docx?|xlsx?|pptx?|pdf|odt)$/i, "").replace(/\s+/g, " ").trim();

async function remapTemplates() {
  if (!TEMPLATES_ID) throw new Fail("DRIVE_TEMPLATES_ID is not set. See DRIVE.md.");
  const files = await listTree(TEMPLATES_ID, "id,webViewLink", 1000);
  const { data: rows, error } = await act.from("drive_templates").select("doc_code,file_id,note,copy_title");
  if (error) throw error;
  const updated: any[] = [], unmatched: any[] = [], ambiguous: any[] = [];
  for (const t of rows ?? []) {
    const fromNote = norm(String(t.note ?? "").split("/").pop()!.split(":")[0]);
    const tries = [fromNote, norm(t.copy_title)].filter(Boolean);
    let hit: any[] = [];
    for (const n of tries) { hit = files.filter((f) => norm(f.name) === n); if (hit.length) break; }
    if (!hit.length && fromNote) hit = files.filter((f) => norm(f.name).startsWith(fromNote));
    if (!hit.length) { unmatched.push({ doc_code: t.doc_code, looked_for: tries }); continue; }
    if (hit.length > 1) ambiguous.push({ doc_code: t.doc_code, names: hit.map((f) => f.folder ? f.folder + " / " + f.name : f.name) });
    const f = hit[0];
    const { error: ue } = await act.from("drive_templates").update({ file_id: f.id }).eq("doc_code", t.doc_code);
    if (ue) { unmatched.push({ doc_code: t.doc_code, looked_for: tries, error: ue.message }); continue; }
    await act.from("doc_types").update({ template_url: f.webViewLink }).eq("code", t.doc_code).then(() => {}, () => {});
    updated.push({ doc_code: t.doc_code, file: f.name, file_id: f.id });
  }
  return { updated, unmatched, ambiguous, files_seen: files.length };
}

// ---------- search inside the documents ----------
async function search(asUser: any, isExco: boolean, text: string) {
  const words = text.trim().slice(0, 100);
  if (words.length < 2) return [];
  const r = await drive("GET", "/files", {
    pageSize: "50", q: `fullText contains '${q(words)}' and mimeType != '${FOLDER}' and trashed = false`,
    fields: "files(id,name,webViewLink,modifiedTime,parents)",
  });
  const files: any[] = r.files ?? [];
  // which activity each file belongs to: its folder, or the folder above it (a subfolder)
  const parents = Array.from(new Set(files.flatMap((f) => (f.parents ?? []).slice(0, 1))));
  const up = new Map<string, string>();   // folder -> its parent
  for (const p of parents) { const f = await getFile(p).catch(() => null); if (f?.parents?.[0]) up.set(p, f.parents[0]); }
  const all = Array.from(new Set([...parents, ...up.values()]));
  const { data: direct } = all.length ? await act.from("activities").select("id,drive_folder_id").in("drive_folder_id", all) : { data: [] };
  const byFolder = new Map((direct ?? []).map((a: any) => [a.drive_folder_id, a.id]));
  // what this person may see (row rules)
  const actIds = Array.from(new Set(Array.from(byFolder.values()) as string[]));
  const { data: visible } = actIds.length ? await asUser.schema("activities").from("activities").select("id,title,ay").in("id", actIds) : { data: [] };
  const seen = new Map((visible ?? []).map((a: any) => [a.id, a]));
  const out = [];
  for (const f of files) {
    const p = (f.parents ?? [])[0];
    const aid = byFolder.get(p) ?? byFolder.get(up.get(p) ?? "") ?? null;
    const a: any = aid ? seen.get(aid as string) : null;
    if (!a && !isExco) continue;   // files outside activities (Finance, Meetings...) only for ExCo
    out.push({ id: f.id, name: f.name, url: f.webViewLink, modified: f.modifiedTime, activity_id: a?.id ?? null, activity: a?.title ?? null, ay: a?.ay ?? null });
  }
  return out;
}

// ---------- Gazette: the closing report's write-up becomes a draft post ----------
// The closing report is found in the activity's folder: the file id given (it must be one of the files folder_files lists),
// or else the file whose name starts with the B1 template's copy title ("Closing report").
async function writeup(aid: string, fileId: string, email: string, name: string | null) {
  const { data: a } = await act.from("activities").select("id,title,ay,body_id,drive_folder_id").eq("id", aid).maybeSingle();
  if (!a) throw new Fail("Activity not found.");
  const { data: existing } = await act.from("posts").select("id").eq("activity_id", aid).limit(1);
  if (existing?.length) throw new Fail("This activity already has a Gazette post.");
  if (!a.drive_folder_id) throw new Fail("This activity has no Drive folder yet.");
  const files = await listTree(a.drive_folder_id, "id");
  let pick = fileId ? files.find((f) => f.id === fileId) : null;
  if (fileId && !pick) throw new Fail("That file is not in this activity's folder.");
  if (!pick) {
    const { data: t } = await act.from("drive_templates").select("copy_title").eq("doc_code", "B1").maybeSingle();
    const pre = norm(t?.copy_title || "Closing report");
    pick = files.find((f) => norm(f.name).startsWith(pre) && f.mimeType === MIME.document);
  }
  if (!pick) throw new Fail("There's no closing report in this activity's Drive folder.");
  if (pick.mimeType !== MIME.document) throw new Fail("The closing report must be a Google Doc.");
  const r = await fetch(`${API}/files/${pick.id}/export?mimeType=text/plain&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${await token()}` } });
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
    const action = body?.action;
    if (action === "folder_files") return reply({ data: await folderFiles(asUser, String(body.aid ?? "")) });
    if (action === "folder_edits") return reply({ data: await folderEdits(asUser, Array.isArray(body.ids) ? body.ids.map(String) : []) });
    if (action === "search") return reply({ data: await search(asUser, isExco, String(body.q ?? "")) });
    if (action === "remap_templates") {
      if (!isExco) return reply({ error: "Only ExCo can re-link the templates." }, 403);
      return reply({ data: await remapTemplates() });
    }
    if (action === "writeup") {
      if (!isExco) return reply({ error: "Only ExCo can make Gazette drafts." }, 403);
      const { data: who } = await asUser.schema("records").rpc("whoami");
      return reply({ data: await writeup(String(body.aid ?? ""), String(body.file_id ?? ""), email, (who as any)?.name ?? null) });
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
