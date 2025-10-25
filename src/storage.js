const STORE_KEY = 'snk_locktoast_v1';
export function loadState(){
  const raw = localStorage.getItem(STORE_KEY);
  if(!raw) return { salt:null, verifier:null, notes:[] };
  try { return JSON.parse(raw); } catch { return { salt:null, verifier:null, notes:[] }; }
}
export function saveState(state){ localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
