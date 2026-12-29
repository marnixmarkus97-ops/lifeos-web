// Wat je bij je opdracht schrijft: versleuteld op dit apparaat, zelfde vorm als NoteCipher.kt op je telefoon.
// De sleutel is afgeleid van je dagboeksleutel, maar het dagboek gaat er niet mee open. Hij staat hier zo opgeslagen dat hij er niet meer uit te halen is.
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const enc = new TextEncoder();

/** De 16 bytes uit de code van je telefoon, of null als er een typfout in zit. */
export async function readCode(code) {
  const clean = code.toUpperCase().replace(/[^A-Z2-7]/g, ""), out = []; let buf = 0, bits = 0;
  for (const c of clean) { buf = ((buf << 5) | ALPHABET.indexOf(c)) & 0xfff; bits += 5; if (bits >= 8) { out.push((buf >> (bits - 8)) & 255); bits -= 8; } }
  if (clean.length !== 29) return null;
  const raw = new Uint8Array(out.slice(0, 16)), sum = new Uint8Array(await crypto.subtle.digest("SHA-256", raw));
  return out[16] === sum[0] && out[17] === sum[1] ? raw : null;
}
export const importKey = (raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
const how = (iv, day) => ({ name: "AES-GCM", iv, additionalData: enc.encode("course:" + day), tagLength: 128 });

export async function seal(key, day, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return "v1:" + hex(iv) + hex(new Uint8Array(await crypto.subtle.encrypt(how(iv, day), key, enc.encode(text))));
}
/** Null als de tekst met een andere sleutel of voor een andere dag geschreven is. */
export async function open(key, day, sealed) {
  try {
    const b = new Uint8Array(sealed.slice(3).match(/../g).map((x) => parseInt(x, 16)));
    return new TextDecoder().decode(await crypto.subtle.decrypt(how(b.slice(0, 12), day), key, b.slice(12)));
  } catch { return null; }
}

function store(mode, act) {
  return new Promise((ok, no) => {
    const r = indexedDB.open("lifeos-notes", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("keys"); r.onerror = () => no(r.error);
    r.onsuccess = () => { const db = r.result, t = act(db.transaction("keys", mode).objectStore("keys")); t.onsuccess = () => { db.close(); ok(t.result); }; t.onerror = () => { db.close(); no(t.error); }; };
  });
}
export const loadKey = () => store("readonly", (s) => s.get("note")).catch(() => null);
export const saveKey = (key) => store("readwrite", (s) => s.put(key, "note"));
export const dropKey = () => store("readwrite", (s) => s.delete("note")).catch(() => {});
