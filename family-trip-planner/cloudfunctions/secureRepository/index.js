const cloud = require("wx-server-sdk");
const crypto = require("crypto");

const COLLECTION = "secure_repository_states";
const ENCRYPTED_PREFIX = "enc:v1:";
const IV_LENGTH = 12;
const MIN_KEY_BYTES = 32;

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();

exports.main = async (event) => {
  const context = cloud.getWXContext();
  if (!context.OPENID) {
    throw new Error("Missing WeChat OPENID");
  }

  if (event.action === "loadState") {
    return { state: await loadState(context.OPENID) };
  }

  if (event.action === "getSession") {
    return { account: createSessionAccount(context.OPENID) };
  }

  if (event.action === "saveState") {
    await saveState(context.OPENID, event.state);
    return { ok: true };
  }

  throw new Error(`Unsupported secure repository action: ${event.action}`);
};

async function loadState(openId) {
  try {
    const record = await db.collection(COLLECTION).doc(toOwnerKey(openId)).get();
    const payload = record.data && record.data.payload;
    return typeof payload === "string" ? decryptState(payload) : undefined;
  } catch (error) {
    if (isMissingDocument(error)) {
      return undefined;
    }
    throw error;
  }
}

async function saveState(openId, state) {
  await db.collection(COLLECTION).doc(toOwnerKey(openId)).set({
    data: {
      payload: encryptState(state),
      updatedAt: db.serverDate()
    }
  });
}

function encryptState(state) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", deriveKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(state), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptState(payload) {
  if (!payload.startsWith(ENCRYPTED_PREFIX)) {
    throw new Error("Invalid encrypted repository payload");
  }

  const [ivHex, tagHex, encryptedHex] = payload.slice(ENCRYPTED_PREFIX.length).split(":");
  if (!ivHex || !tagHex || !encryptedHex) {
    throw new Error("Invalid encrypted repository payload format");
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", deriveKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(encryptedHex, "hex")), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8"));
}

function deriveKey() {
  const keyMaterial = process.env.SECURE_REPOSITORY_KEY;
  if (!keyMaterial || Buffer.byteLength(keyMaterial, "utf8") < MIN_KEY_BYTES) {
    throw new Error("SECURE_REPOSITORY_KEY must contain at least 32 bytes");
  }
  return crypto.createHash("sha256").update(keyMaterial).digest();
}

function toOwnerKey(openId) {
  return crypto.createHash("sha256").update(openId).digest("hex");
}

function createSessionAccount(openId) {
  const now = new Date().toISOString();
  const ownerKey = toOwnerKey(openId);
  return {
    id: `owner-${ownerKey}`,
    wechatOpenId: `openid-hash-${ownerKey}`,
    status: "active",
    createdAt: now,
    updatedAt: now
  };
}

function isMissingDocument(error) {
  const message = `${error && error.message ? error.message : ""} ${error && error.errMsg ? error.errMsg : ""}`;
  return message.includes("does not exist") || message.includes("document not exist");
}
