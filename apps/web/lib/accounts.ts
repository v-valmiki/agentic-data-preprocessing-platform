// Profiles are local to this browser. Only the active tab gets an unlock key.
const sessionName = "numa-session-v1";
const enc = new TextEncoder();
export type Account = {
  name: string;
  id: string;
  key?: CryptoKey;
  expires: number;
};
type Profile = {
  name: string;
  id: string;
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  proof: ArrayBuffer;
};
function profiles() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("numa-profiles", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("profiles");
    r.onerror = () => reject(r.error);
    r.onsuccess = () => resolve(r.result);
  });
}
function request<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function profile(name: string): Promise<Profile | undefined> {
  const db = await profiles();
  try {
    return await request(
      db
        .transaction("profiles")
        .objectStore("profiles")
        .get(name.toLowerCase()),
    );
  } finally {
    db.close();
  }
}
async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
      material,
      256,
    ),
  );
}
function unlock(bytes: Uint8Array<ArrayBuffer>) {
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}
async function check(p: Profile, key: CryptoKey) {
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: p.iv },
    key,
    p.proof,
  );
  if (new TextDecoder().decode(decrypted) !== p.id)
    throw Error("Invalid account");
}
export async function signIn(name: string, password: string, create: boolean) {
  name = name.trim();
  if (!/^[a-zA-Z0-9._-]{3,40}$/.test(name))
    throw Error("Use 3–40 letters, numbers, dots, underscores or hyphens.");
  const current = await profile(name);
  if (create && current)
    throw Error(
      "That username already exists in this browser. Sign in instead.",
    );
  if (create && password.length < 10)
    throw Error("Use at least 10 characters.");
  const salt = current?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const bytes = await derive(password, salt);
  const key = await unlock(bytes);
  if (create) {
    const iv = crypto.getRandomValues(new Uint8Array(12)),
      id = crypto.randomUUID();
    const proof = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      enc.encode(id),
    );
    const db = await profiles();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("profiles", "readwrite");
        tx.objectStore("profiles").add(
          { name, id, salt, iv, proof },
          name.toLowerCase(),
        );
        tx.oncomplete = () => resolve();
        tx.onabort = () =>
          reject(
            Error("Could not save this profile. Try a different username."),
          );
      });
    } finally {
      db.close();
    }
  } else {
    try {
      if (!current) throw Error();
      await check(current, key);
    } catch {
      throw Error(
        "Check your username and password. Accounts only work in the browser where you created them.",
      );
    }
  }
  sessionStorage.setItem(
    sessionName,
    JSON.stringify({
      name,
      bytes: Array.from(bytes),
      expires: Date.now() + 8 * 3600000,
    }),
  );
}
export function guest() {
  sessionStorage.setItem(
    sessionName,
    JSON.stringify({ guest: true, expires: Date.now() + 8 * 3600000 }),
  );
}
export function logout() {
  sessionStorage.removeItem(sessionName);
}
export async function active(): Promise<Account | null> {
  try {
    const s = JSON.parse(sessionStorage.getItem(sessionName) || "null");
    if (!s || !Number.isFinite(s.expires) || s.expires <= Date.now()) {
      logout();
      return null;
    }
    if (s.guest) return { name: "Guest", id: "guest", expires: s.expires };
    const p = await profile(s.name);
    if (!p) return null;
    const key = await unlock(new Uint8Array(s.bytes));
    await check(p, key);
    return { id: p.id, name: p.name, key, expires: s.expires };
  } catch {
    return null;
  }
}
export async function seal(id: string, data: unknown, key: CryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return {
    id,
    iv,
    data: await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: enc.encode(id) },
      key,
      enc.encode(JSON.stringify(data)),
    ),
  };
}
export async function unseal(
  row: { id: string; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer },
  key: CryptoKey,
) {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: row.iv, additionalData: enc.encode(row.id) },
    key,
    row.data,
  );
  return JSON.parse(new TextDecoder().decode(plain));
}
