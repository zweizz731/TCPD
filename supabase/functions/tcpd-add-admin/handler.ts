// 由 Supabase 執行。僅接受目前登入的完整管理員新增一般管理員。
import postgres from "postgres";

const origin = "https://zweizz731.github.io";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, cache-control, pragma",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const result = (status: number) => Response.json({ created: status === 201 }, { status, headers });

function apiKey(name: string, fallback: string) {
  const key = JSON.parse(Deno.env.get(name) || "{}").default || Deno.env.get(fallback);
  if (!key) throw Error("Supabase configuration missing");
  return key as string;
}

// 與 js/supabase.js 的登入計算一致。密碼不作為帳號名稱。
export async function standardAccount(password: string, host: string) {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", bytes.encode(password), "PBKDF2", false, ["deriveBits"]);
  const id = await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", iterations: 600000,
    salt: bytes.encode("tcpd/standard/v1/" + host),
  }, key, 160);
  const hex = Array.from(new Uint8Array(id), n => n.toString(16).padStart(2, "0")).join("");
  return "tcpd-" + hex + "@example.invalid";
}

let db: ReturnType<typeof postgres> | undefined;
function database() {
  const url = Deno.env.get("SUPABASE_DB_URL");
  if (!url) throw Error("Database configuration missing");
  return db ??= postgres(url, {
    prepare: false, max: 1, idle_timeout: 10, connect_timeout: 5,
    ssl: new URL(url).hostname ? "require" : false,
  });
}

export async function handle(req: Request) {
  if (req.headers.get("origin") !== origin) return result(403);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return result(405);
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return result(401);
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      Number(req.headers.get("content-length")) > 512) return result(400);
  try {
    const url = new URL(Deno.env.get("SUPABASE_URL")!);
    const auth = url.origin + "/auth/v1";
    const userResponse = await fetch(auth + "/user", {
      headers: { apikey: apiKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"), authorization },
      redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (!userResponse.ok) return result(userResponse.status === 429 ? 429 : 401);
    const user = await userResponse.json();
    if (!user.id || user.is_anonymous || user.app_metadata?.tcpd_role !== "admin" ||
        user.app_metadata.tcpd_level !== "full") return result(403);
    // 先由 Auth 驗證 JWT，再核對現有名單、角色和該次登入的工作階段。
    const payload = authorization.split(".")[1].replaceAll("-", "+").replaceAll("_", "/");
    const session = JSON.parse(atob(payload)).session_id;
    if (!session) return result(401);
    const sql = database();
    const issuer = () => sql`select 1 from tcpd_private.admins a
      join auth.users u on u.id=a.user_id
      join auth.sessions s on s.user_id=u.id
      where u.id=${user.id} and s.id=${session}
        and (s.not_after is null or s.not_after>now())
        and u.raw_app_meta_data->>'tcpd_role'='admin'
        and u.raw_app_meta_data->>'tcpd_level'='full'`;
    if (!(await sql`select 1 where exists (${issuer()})`).length) return result(403);
    const data = await req.json().catch(() => null);
    if (!data || typeof data.password !== "string" || Object.keys(data).length !== 1) return result(400);
    const password = data.password.toLowerCase();
    if (!/^[!-~]{12,72}$/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password))
      return result(422);
    const email = await standardAccount(password, url.hostname);
    // 新帳號名稱具有唯一性。舊的固定帳號亦須排除密碼重用，資料庫只回傳是否重複。
    const [check] = await sql`select exists (
      select 1 from auth.users u join tcpd_private.admins a on a.user_id=u.id
      where u.email=${email} or (
        u.raw_app_meta_data->>'tcpd_source' is distinct from 'password-v1'
        and u.encrypted_password=extensions.crypt(${password},u.encrypted_password)
      )
    ) as used`;
    if (check.used) return result(409);

    const key = apiKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
    const created = await fetch(auth + "/admin/users", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(7000),
      headers: {
        "Content-Type": "application/json", apikey: key,
        ...(key.startsWith("sb_secret_") ? {} : { Authorization: "Bearer " + key }),
      },
      body: JSON.stringify({
        email, password, email_confirm: true,
        app_metadata: { tcpd_role: "admin", tcpd_level: "standard", tcpd_source: "password-v1" },
      }),
    });
    const account = await created.json();
    if (!created.ok) {
      if (["email_exists", "user_already_exists"].includes(account.error_code)) return result(409);
      if (account.error_code === "weak_password") return result(422);
      return result(created.status === 429 ? 429 : 502);
    }
    if (!account.id || account.email !== email) return result(502);
    // 只納入剛建立且身分符合的帳號。絕不替現有帳號更換密碼或提升權限。
    const linked = await sql`insert into tcpd_private.admins (user_id)
      select u.id from auth.users u
      where u.id=${account.id} and u.email=${email}
        and u.raw_app_meta_data->>'tcpd_role'='admin'
        and u.raw_app_meta_data->>'tcpd_level'='standard'
        and u.raw_app_meta_data->>'tcpd_source'='password-v1'
        and exists (${issuer()})
      returning user_id`;
    return result(linked.length === 1 ? 201 : 403);
  } catch {
    // 不回傳或記錄 Auth、資料庫的原始錯誤與請求內容。
    return result(503);
  }
}
