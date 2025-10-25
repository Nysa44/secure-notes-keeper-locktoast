import { deriveKey, encryptString, decryptString, b64 } from './crypto.js';
import { loadState, saveState } from './storage.js';

const CHECK_TEXT = 'SecureNotesKeeper:verifier';
let state = loadState();
let session = { unlocked:false, key:null, colorCycle:['v','c','g','o','p'] };

const els = {
  notes: document.getElementById('notes'),
  tmpl: document.getElementById('note-card'),
  modal: document.getElementById('note-modal'),
  form: document.getElementById('note-form'),
  title: document.getElementById('note-title'),
  content: document.getElementById('note-content'),
  modalTitle: document.getElementById('modal-title'),
  btnDelete: document.getElementById('btn-delete'),
  btnAdd: document.getElementById('btn-add'),
  btnExport: document.getElementById('btn-export'),
  importLabel: document.getElementById('import-label'),
  fileImport: document.getElementById('file-import'),
  btnUnlock: document.getElementById('btn-unlock'),
  btnLock: document.getElementById('btn-lock'),
  authState: document.getElementById('auth-state'),
  password: document.getElementById('password'),
  search: document.getElementById('search'),
  closeModal: document.getElementById('close-modal'),
};

function uid(){ return (crypto.randomUUID ? crypto.randomUUID() : ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16))); }
function time(ts){ return new Date(ts).toLocaleString(); }
function previewText(str){ const s=(str||'').trim().replace(/\s+/g,' '); return s.length>120? s.slice(0,117)+'…':s; }

function setLockedUI(locked){
  els.authState.textContent = locked ? '🔒 Locked' : '🔓 Unlocked';
  els.btnAdd.disabled = locked;
  els.btnExport.disabled = locked;
  els.fileImport.disabled = locked;
  els.importLabel.classList.toggle('disabled', locked);
  els.importLabel.setAttribute('aria-disabled', String(locked));
}

async function setupIfFirstTime(password){
  if(state.salt && state.verifier) return;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt);
  const verifier = await encryptString(key, CHECK_TEXT);
  state.salt = b64.from(salt);
  state.verifier = verifier;
  saveState(state);
}

async function unlock(password){
  try{
    await setupIfFirstTime(password);
    const key = await deriveKey(password, b64.to(state.salt));
    const check = await decryptString(key, state.verifier);
    if(check !== CHECK_TEXT) throw new Error('bad password');
    session.unlocked = true; session.key = key; setLockedUI(false); render();
  }catch(e){ alert('Incorrect password.'); }
}
function lock(){ session.unlocked=false; session.key=null; setLockedUI(true); render(); }

// CRUD
async function createNote(title, content){
  if(!session.unlocked) return alert('Unlock first.');
  const payload = await encryptString(session.key, content);
  state.notes.unshift({ id: uid(), title, payload, createdAt: Date.now(), updatedAt: Date.now(), color: session.colorCycle[0] });
  saveState(state); render();
}
async function updateNote(id, title, content){
  const note = state.notes.find(n=>n.id===id); if(!note) return;
  note.title = title;
  note.payload = await encryptString(session.key, content);
  note.updatedAt = Date.now();
  saveState(state); render();
}
async function deleteNote(id){
  state.notes = state.notes.filter(n=>n.id!==id);
  saveState(state); render();
}
async function readNoteContent(note){
  if(!session.unlocked) throw new Error('Locked');
  return decryptString(session.key, note.payload);
}

// Render
async function render(){
  const q = (els.search.value||'').trim().toLowerCase();
  els.notes.innerHTML = '';
  if(!state.notes.length){
    const div = document.createElement('div');
    div.className = 'card empty';
    div.textContent = session.unlocked ? 'No notes yet. Click “New Note” to add your first encrypted note.' : 'Enter your master password and click Unlock to access notes.';
    els.notes.appendChild(div); return;
  }
  for(const note of state.notes){
    if(q){
      let body = '';
      if(session.unlocked){
        try{ body = await readNoteContent(note); }catch{}
      }
      const hay = (note.title+"\n"+body).toLowerCase();
      if(!hay.includes(q)) continue;
    }
    const frag = els.tmpl.content.cloneNode(true);
    const card = frag.querySelector('.note');
    card.querySelector('[data-ref=title]').textContent = note.title;
    card.querySelector('[data-ref=meta]').textContent = `Updated ${time(note.updatedAt)}`;
    card.querySelector('.tag').classList.add(note.color||'v');
    const preview = frag.querySelector('[data-ref=preview]');
    if(session.unlocked){
      try{
        const body = await readNoteContent(note);
        const span = document.createElement('div');
        span.className='chip'; span.textContent = previewText(body); preview.appendChild(span);
      }catch{
        const span = document.createElement('div'); span.className='chip'; span.textContent = 'Locked'; preview.appendChild(span);
      }
    } else {
      const span = document.createElement('div'); span.className='chip'; span.textContent = 'Encrypted'; preview.appendChild(span);
    }
    card.querySelector('[data-action=open]').onclick = async () => {
      if(!session.unlocked) return alert('Unlock first.');
      editingId = note.id;
      els.modalTitle.textContent = 'Edit Note';
      els.title.value = note.title;
      els.content.value = await readNoteContent(note);
      els.btnDelete.style.display = '';
      els.modal.showModal();
    };
    card.querySelector('[data-action=copy]').onclick = async () => {
      if(!session.unlocked) return alert('Unlock first.');
      try{
        const txt = await readNoteContent(note);
        await navigator.clipboard.writeText(txt);
        toast('Copied to clipboard.');
      }catch{ alert('Failed to copy.'); }
    };
    card.querySelector('[data-action=recolor]').onclick = () => {
      const idx = session.colorCycle.indexOf(note.color||'v');
      note.color = session.colorCycle[(idx+1)%session.colorCycle.length];
      saveState(state); render();
    };
    els.notes.appendChild(frag);
  }
}

// Events
let editingId = null;
els.btnUnlock.onclick = () => unlock(els.password.value);
els.btnLock.onclick = () => lock();
els.btnAdd.onclick = () => { if(!session.unlocked) return alert('Unlock first.'); editingId=null; els.modalTitle.textContent='New Note'; els.title.value=''; els.content.value=''; els.btnDelete.style.display='none'; els.modal.showModal(); els.title.focus(); };
els.search.addEventListener('input', ()=>render());
document.addEventListener('keydown', (e)=>{ if(e.key==='/' && document.activeElement.tagName!=='INPUT' && document.activeElement.tagName!=='TEXTAREA'){ e.preventDefault(); els.search.focus(); } });
document.getElementById('close-modal').onclick = ()=> els.modal.close();
document.getElementById('btn-delete').onclick = async ()=>{ if(editingId && confirm('Delete this note?')){ await deleteNote(editingId); els.modal.close(); } };
els.form.addEventListener('keydown', (e)=>{ if((e.ctrlKey||e.metaKey) && e.key==='Enter'){ e.preventDefault(); els.form.requestSubmit(); }});
els.form.addEventListener('submit', async (e)=>{
  e.preventDefault();
  const title = els.title.value.trim();
  const content = els.content.value;
  if(!title||!content) return;
  if(editingId){ await updateNote(editingId, title, content); }
  else { await createNote(title, content); }
  els.modal.close();
});

// Export/Import — disabled + toast when locked; runtime guard too.
// Use capture and stopImmediatePropagation to block any bubbling attempts.
els.btnExport.addEventListener('click', (ev)=>{
  if(!session.unlocked){
    ev.preventDefault(); ev.stopPropagation();
    if(ev.stopImmediatePropagation) ev.stopImmediatePropagation();
    toast('🔒 Unlock first to use Export or Import.');
    return;
  }
  const blob = new Blob([JSON.stringify(state,null,2)], {type:'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'secure-notes-backup.json'; a.click(); URL.revokeObjectURL(a.href);
}, true);

els.importLabel.addEventListener('click', (ev)=>{
  if(!session.unlocked){
    ev.preventDefault(); ev.stopPropagation();
    if(ev.stopImmediatePropagation) ev.stopImmediatePropagation();
    toast('🔒 Unlock first to use Export or Import.');
  }
}, true);

els.fileImport.addEventListener('click', (ev)=>{
  if(!session.unlocked){
    ev.preventDefault(); ev.stopPropagation();
    if(ev.stopImmediatePropagation) ev.stopImmediatePropagation();
    toast('🔒 Unlock first to use Export or Import.');
  }
}, true);

els.fileImport.onchange = async (e)=>{
  if(!session.unlocked){
    e.target.value=''; return;
  }
  const file = e.target.files[0]; if(!file) return;
  try{
    const txt = await file.text();
    const data = JSON.parse(txt);
    if(!data.notes || !data.salt || !data.verifier) throw new Error('Invalid backup');
    state = data; saveState(state); lock(); render();
    toast('Imported. Please unlock to view.');
  }catch(err){ alert('Failed to import backup.'); }
  e.target.value='';
};

// PWA
if('serviceWorker' in navigator){ window.addEventListener('load', ()=> navigator.serviceWorker.register('./sw.js?v=toast3')); }

function toast(msg){
  const t = document.createElement('div');
  t.textContent = msg; t.style.position='fixed'; t.style.left='50%'; t.style.top='20px'; t.style.transform='translateX(-50%)';
  t.style.background='rgba(0,0,0,.85)'; t.style.color='#fff'; t.style.padding='10px 14px'; t.style.borderRadius='12px'; t.style.zIndex='9999';
  document.body.appendChild(t); setTimeout(()=>t.remove(),1700);
}

// Initial paint
setLockedUI(true); render();
