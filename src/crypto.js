export const enc = new TextEncoder();
export const dec = new TextDecoder();
export const b64 = {
  from(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes)));},
  to(str){return Uint8Array.from(atob(str), c=>c.charCodeAt(0));}
};
export async function deriveKey(password, salt){
  const pwKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations:200000, hash:'SHA-256'}, pwKey, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
}
export async function encryptString(key, plaintext){
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, enc.encode(plaintext));
  return { iv: b64.from(iv), data: b64.from(ct) };
}
export async function decryptString(key, payload){
  const iv = b64.to(payload.iv);
  const bytes = b64.to(payload.data);
  const pt = await crypto.subtle.decrypt({name:'AES-GCM', iv}, key, bytes);
  return dec.decode(pt);
}
