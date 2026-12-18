const { UUID, owns } = require("./authorization");
const { writeAudit } = require("./audit");
const MAX_FILE_BYTES = 10 * 1024 * 1024;
// Internal adapter, not an upload/provisioning endpoint. Module owners must check
// purpose/record assignment before granting non-owner access; default denies it.
function createPrivateFileAccess({ getPrisma, readObject, canRead = async () => false }) {
  return async (user, id) => {
    if (!UUID.test(id) || user?.accountStatus !== "ACTIVE") return null;
    const prisma = getPrisma();
    const file = await prisma.privateFile.findUnique({ where: { id } });
    if (!file || file.deletedAt || file.size < 1 || file.size > MAX_FILE_BYTES ||
        (!owns(user, file.ownerId) && !await canRead(user, file))) return null;
    if (!readObject) throw new Error("Private storage is not configured.");
    const body = await readObject(file.objectKey);
    if (!Buffer.isBuffer(body) || body.length !== file.size) throw new Error("Invalid private object.");
    await writeAudit(prisma, { actorId: user.id, targetType: "PRIVATE_FILE", targetId: file.id, action: "FILE_READ", reason: "AUTHORIZED_FILE_ACCESS" });
    // Deliberately do not return storage paths, provider URLs or credentials.
    return { body, filename: file.filename, mediaType: file.mediaType };
  };
}
function createSupabaseObjectReader(env = process.env, fetchImpl = fetch) {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, PRIVATE_STORAGE_BUCKET } = env;
  let base;
  try { base = new URL(SUPABASE_URL); } catch { return undefined; }
  if (base.protocol !== "https:" || !base.hostname.endsWith(".supabase.co") || base.pathname !== "/" ||
      base.username || base.password || base.search || base.hash || !SUPABASE_SERVICE_ROLE_KEY ||
      !/^[a-z0-9_-]{1,80}$/.test(PRIVATE_STORAGE_BUCKET ?? "")) return undefined;
  return async key => {
    if (typeof key !== "string" || key.length > 500 || key.split("/").some(part => !/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?$/.test(part)))
      throw new Error("Invalid private object key.");
    const response = await fetchImpl(`${base.origin}/storage/v1/object/${encodeURIComponent(PRIVATE_STORAGE_BUCKET)}/${key.split("/").map(encodeURIComponent).join("/")}`, {
      headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, apikey: SUPABASE_SERVICE_ROLE_KEY },
      redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error("Private object unavailable.");
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.length;
        if (size > MAX_FILE_BYTES) throw new Error("Private object too large.");
        chunks.push(Buffer.from(part.value));
      }
    } finally { await reader.cancel(); }
    return Buffer.concat(chunks);
  };
}
module.exports = { createPrivateFileAccess, createSupabaseObjectReader };
