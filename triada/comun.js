/* Triada by 3M Consultora · utilidades comunes de las demos */
(function(){
  const T = {};
  T.$ = (s, r) => (r || document).querySelector(s);
  T.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  T.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  T.gs = n => 'Gs. ' + Math.round(n || 0).toLocaleString('es-PY').replace(/,/g, '.');
  T.num = n => Math.round(n || 0).toLocaleString('es-PY').replace(/,/g, '.');
  T.parse = s => parseInt(String(s || '').replace(/\D/g, ''), 10) || 0;
  T.ini = n => n.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();

  const DIAS = ['dom','lun','mar','mié','jue','vie','sáb'];
  const DIAS_L = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
  T.dias = DIAS;
  T.hoy = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
  T.key = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth()+1).padStart(2,'0') + '-' + String(x.getDate()).padStart(2,'0'); };
  T.addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  T.fechaCorta = d => { const x = new Date(d); return DIAS[x.getDay()] + ' ' + String(x.getDate()).padStart(2,'0') + '/' + String(x.getMonth()+1).padStart(2,'0'); };
  T.fechaLarga = d => { const x = new Date(d); return DIAS_L[x.getDay()] + ' ' + x.getDate() + '/' + String(x.getMonth()+1).padStart(2,'0'); };
  T.dm = d => { const x = new Date(d); return String(x.getDate()).padStart(2,'0') + '/' + String(x.getMonth()+1).padStart(2,'0'); };
  T.hora = d => { const x = d ? new Date(d) : new Date(); return String(x.getHours()).padStart(2,'0') + ':' + String(x.getMinutes()).padStart(2,'0'); };
  /* hora relativa a ahora (en minutos), dentro del horario comercial */
  T.rel = off => { const n = new Date(); let m = n.getHours() * 60 + n.getMinutes() + off; m = Math.max(6 * 60, Math.min(23 * 60 + 30, m)); m = Math.round(m / 5) * 5; return String(Math.floor(m / 60)).padStart(2,'0') + ':' + String(m % 60).padStart(2,'0'); };
  T.minutos = hhmm => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };

  /* estado guardado en el navegador (cada demo el suyo) */
  T.store = function(nombre, semilla){
    const k = 'triada-demo-' + nombre + '-v1';
    let st = null;
    try { const raw = localStorage.getItem(k); if (raw) st = JSON.parse(raw); } catch(e) {}
    if (!st || st.dia !== T.key(T.hoy())) st = semilla();
    st.dia = T.key(T.hoy());
    return {
      get: () => st,
      save: () => { try { localStorage.setItem(k, JSON.stringify(st)); } catch(e) {} },
      reset: () => { st = semilla(); st.dia = T.key(T.hoy()); try { localStorage.removeItem(k); } catch(e) {} return st; }
    };
  };

  let tt;
  T.toast = msg => {
    let el = T.$('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('show');
    clearTimeout(tt); tt = setTimeout(() => el.classList.remove('show'), 2400);
  };

  /* hoja inferior */
  T.sheet = (titulo, html, onMount) => {
    let bg = T.$('.sheet-bg');
    if (!bg) {
      bg = document.createElement('div'); bg.className = 'sheet-bg';
      bg.addEventListener('click', e => { if (e.target === bg) T.close(); });
      document.body.appendChild(bg);
    }
    bg.innerHTML = '<div class="sheet" role="dialog" aria-label="' + T.esc(titulo) + '"><div class="grab"></div><h3>' + T.esc(titulo) +
      '<button aria-label="Cerrar" data-x>×</button></h3>' + html + '</div>';
    bg.classList.add('open');
    T.$('[data-x]', bg).onclick = T.close;
    if (onMount) onMount(T.$('.sheet', bg));
  };
  T.close = () => { const bg = T.$('.sheet-bg'); if (bg) { bg.classList.remove('open'); bg.innerHTML = ''; } };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') T.close(); });

  /* WhatsApp: abre el chat con el texto listo */
  T.wa = (tel, texto) => {
    const n = String(tel || '').replace(/\D/g, '').replace(/^0/, '595');
    const url = 'https://wa.me/' + n + '?text=' + encodeURIComponent(texto);
    window.open(url, '_blank', 'noopener');
  };

  /* foto (factura, comprobante) */
  T.foto = (input, cb) => {
    const f = input.files && input.files[0]; if (!f) return;
    const img = new Image(); const r = new FileReader();
    r.onload = () => { img.onload = () => {
      const c = document.createElement('canvas'); const s = Math.min(1, 480 / Math.max(img.width, img.height));
      c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      cb(c.toDataURL('image/jpeg', .7));
    }; img.src = r.result; };
    r.readAsDataURL(f);
  };

  /* entradas con separador de miles mientras se escribe */
  document.addEventListener('input', e => {
    if (e.target.matches('input[data-gs]')) {
      const v = T.parse(e.target.value); e.target.value = v ? T.num(v) : '';
    }
  });

  T.LOGO = '<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="22" fill="#141b28"/><g fill="none" stroke="#d4ad6c" stroke-width="7"><path d="M18 58 L50 30 L82 58"/><path d="M29 72 L50 53.5 L71 72"/><path d="M40 85 L50 76 L60 85"/></g></svg>';

  T.barra = (onReset) => {
    const b = document.createElement('div'); b.className = 'demo-bar';
    b.innerHTML = '<a href="../index.html">' + T.LOGO + '<span>Triada · demo con datos de ejemplo</span></a><button type="button">Reiniciar demo</button>';
    b.querySelector('button').onclick = () => { onReset(); T.toast('Demo reiniciada'); };
    return b;
  };

  T.icon = {
    hoy:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    gasto:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/></svg>',
    chart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    caja:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="13" rx="2"/><circle cx="12" cy="12.5" r="2.5"/><path d="M6 6V4h12v2"/></svg>',
    lista:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
    doc:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
    truck:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 4h14v12H1zM15 9h4l3 3v4h-7"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/></svg>',
    people:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2 21c0-3.9 3.1-7 7-7s7 3.1 7 7"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M22 21c0-3-1.8-5.6-4.5-6.6"/></svg>',
    check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12l3 3 5-6"/></svg>',
    money:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
    clock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/></svg>'
  };

  window.T = T;
})();
