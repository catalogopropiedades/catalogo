/* Triada · Panel interno de 3M Consultora
   Propiedades + generador de contenido + tareas, consultas, publicaciones, pautas y equipo.
   Datos en Supabase (ver supabase/LEEME.md). Sin frameworks. */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast = m => { const t=$('#toast'); t.textContent=m; t.style.display='block'; clearTimeout(t._h); t._h=setTimeout(()=>t.style.display='none',2600); };
const VISTAS = ['vLogin','vConfig','vInicio','vList','vEdit','vGen','vMod','vEquipo'];
function show(id) {
  const enApp = !['vLogin','vConfig'].includes(id);
  $('#app').classList.toggle('hidden', !enApp);
  VISTAS.forEach(v => $('#'+v).classList.toggle('hidden', v !== id));
  window.scrollTo(0,0);
}
const cfg = window.TRIADA || {};
if (!cfg.url || cfg.url.startsWith('PEGAR')) { show('vConfig'); throw new Error('config'); }
const sb = supabase.createClient(cfg.url, cfg.anonKey);
const CATALOGO = 'https://catalogopropiedades.github.io/catalogo/';

// ---------- utilidades ----------
const num = v => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/\./g,'').replace(',','.')); return isNaN(n) ? null : n; };
const fmt = n => n == null ? '' : Math.round(Number(n)).toLocaleString('es-PY').replace(/,/g,'.');
const fmtDec = n => n == null ? '' : Number(n).toLocaleString('es-PY', { maximumFractionDigits: 2 });
const slug = t => t.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,50);
const hoyISO = () => { const d = new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const sumarDias = (iso, n) => { const d = new Date(iso+'T12:00:00'); d.setDate(d.getDate()+n); return d.toISOString().slice(0,10); };
const fecha = iso => iso ? iso.slice(8,10)+'/'+iso.slice(5,7)+'/'+iso.slice(0,4) : '';
const fechaCorta = iso => iso ? iso.slice(8,10)+'/'+iso.slice(5,7) : '';
const gs = n => 'Gs. ' + fmt(n || 0);
const mon = m => m === 'Gs' ? 'Gs. ' : 'USD ';
// Precio total: si no hay, se calcula con precio por unidad × superficie (misma unidad)
function totalDe(p) {
  if (p.precio_total != null) return p.precio_total;
  if (p.precio_por_unidad != null && p.superficie && p.unidad_precio && p.unidad_precio === p.superficie_unidad) return p.precio_por_unidad * p.superficie;
  return null;
}
function precioTxt(p, largo) {
  if (p.consultar || (p.precio_total == null && p.precio_por_unidad == null)) return 'Consultar';
  const t = totalDe(p);
  if (p.precio_total == null && p.precio_por_unidad != null) {
    const u = mon(p.moneda) + fmt(p.precio_por_unidad) + ' / ' + (p.unidad_precio || 'unidad');
    return t != null && largo ? u + ' (total ' + mon(p.moneda) + fmt(t) + ')' : u;
  }
  return mon(p.moneda) + fmt(t);
}
const supTxt = p => p.superficie ? fmtDec(p.superficie) + ' ' + (p.superficie_unidad || '') : '';
const ciudad = z => { if (!z) return ''; const parts = z.split(',').map(s => s.trim()).filter(Boolean); return parts[parts.length-1]; };
const waNum = t => { let d = String(t||'').replace(/\D/g,''); if (!d) return ''; if (d.startsWith('0')) d = '595' + d.slice(1); else if (!d.startsWith('595')) d = '595' + d; return d; };

// ---------- estado ----------
let yo = null, puedeEditar = false;
let props = [], cur = null, curFotos = [], curEstado = 'disponible';
const D = { tareas: [], consultas: [], publicaciones: [], pautas: [], equipo: [] };
let vista = 'inicio';

// ---------- sesión ----------
async function boot() {
  const { data:{ session } } = await sb.auth.getSession();
  if (!session) return show('vLogin');
  const { data } = await sb.from('equipo').select('*').eq('user_id', session.user.id).maybeSingle();
  if (!data) { await sb.auth.signOut(); $('#loginErr').textContent = 'Tu usuario no está habilitado en el equipo. Pedile acceso al administrador.'; return show('vLogin'); }
  yo = data; puedeEditar = yo.rol !== 'lector';
  document.body.classList.toggle('lector', !puedeEditar);
  $('#who').textContent = yo.nombre + ' · ' + yo.rol;
  await cargarTodo();
  ir(location.hash.slice(1) || 'inicio');
}
async function cargarTodo() {
  const [p, ...rest] = await Promise.all([
    sb.from('propiedades').select('*').order('orden', { nullsFirst:true }).order('creado', { ascending:false }),
    sb.from('tareas').select('*').order('vence', { nullsFirst:false }),
    sb.from('consultas').select('*').order('editado', { ascending:false }),
    sb.from('publicaciones').select('*').order('publicada', { ascending:false }),
    sb.from('pautas').select('*').order('inicio', { ascending:false }),
    sb.from('equipo').select('*').order('nombre'),
  ]);
  if (p.error) toast('No se pudo cargar: ' + p.error.message); else props = p.data;
  ['tareas','consultas','publicaciones','pautas','equipo'].forEach((k,i) => {
    if (rest[i].error) { D[k] = []; D._faltaTabla = D._faltaTabla || /does not exist|schema cache/.test(rest[i].error.message); }
    else D[k] = rest[i].data;
  });
  if (D._faltaTabla) toast('Faltan las tablas nuevas: correr supabase/schema-gestion.sql');
  pintarBadges();
}
const propNombre = id => props.find(p => p.id === id)?.titulo || '';

// ---------- navegación ----------
function ir(v) {
  vista = v; history.replaceState(null, '', '#'+v);
  $$('#nav button').forEach(b => b.setAttribute('aria-current', b.dataset.v === v));
  if (v === 'inicio') { pintarInicio(); show('vInicio'); }
  else if (v === 'props') { render(); show('vList'); }
  else if (v === 'equipo') { pintarEquipo(); show('vEquipo'); }
  else if (MODS[v]) { abrirModulo(v); show('vMod'); }
  else ir('inicio');
}
$$('#nav button').forEach(b => b.onclick = () => ir(b.dataset.v));

// ---------- reglas de negocio ----------
const tareaAbierta = t => t.estado !== 'hecha';
const tareaVencida = t => tareaAbierta(t) && t.vence && t.vence < hoyISO();
const consultaAbierta = c => !['cerrada','perdida'].includes(c.etapa);
const proximaRenov = p => p.estado === 'activa' && p.renovar_cada ? sumarDias(p.publicada, p.renovar_cada) : null;
const toca = p => { const r = proximaRenov(p); return r && r <= hoyISO(); };
const pautaVigente = a => a.estado === 'activa';
function pintarBadges() {
  const n = { tareas: D.tareas.filter(t => tareaAbierta(t) && t.vence && t.vence <= hoyISO()).length,
    consultas: D.consultas.filter(c => consultaAbierta(c) && c.proximo_fecha && c.proximo_fecha <= hoyISO()).length,
    publicaciones: D.publicaciones.filter(toca).length };
  $$('#nav button').forEach(b => { const k = b.dataset.v; b.querySelector('.n')?.remove(); if (n[k]) b.insertAdjacentHTML('beforeend', `<span class="n">${n[k]}</span>`); });
}

// ---------- inicio ----------
function itemHTML(t, s, extra = '') { return `<div class="grow"><div class="t">${t}</div><div class="s">${s}</div></div>${extra}`; }
function lista(el, items, vacio) {
  el.innerHTML = items.length ? '' : `<div class="empty">${vacio}</div>`;
  items.forEach(([html, fn]) => { const d = document.createElement('div'); d.className = 'item'; d.innerHTML = html; d.onclick = fn; el.appendChild(d); });
}
function pintarInicio() {
  const h = new Date().getHours();
  $('#saludo').textContent = (h < 12 ? 'Buen día' : h < 19 ? 'Buenas tardes' : 'Buenas noches') + ', ' + yo.nombre;
  $('#hoyTxt').textContent = new Date().toLocaleDateString('es-PY', { weekday:'long', day:'2-digit', month:'2-digit', year:'numeric' });
  const c = e => props.filter(p => p.estado === e).length;
  const abiertas = D.consultas.filter(consultaAbierta).length;
  $('#kpis').innerHTML = [['Disponibles', c('disponible'), 'props'], ['Reservadas', c('reservada'), 'props'], ['Vendidas', c('vendida'), 'props'], ['Consultas abiertas', abiertas, 'consultas']]
    .map(([l,n,v]) => `<div class="kpi" data-v="${v}" style="cursor:pointer"><b>${n}</b><span>${l}</span></div>`).join('');
  $$('#kpis .kpi').forEach(k => k.onclick = () => ir(k.dataset.v));

  const hoy = hoyISO();
  const tareas = D.tareas.filter(t => tareaAbierta(t) && (!t.vence || t.vence <= sumarDias(hoy, 1)))
    .sort((a,b) => (a.vence||'9').localeCompare(b.vence||'9'));
  lista($('#dTareas'), tareas.slice(0, 8).map(t => [itemHTML(esc(t.titulo),
    [t.responsable, t.vence ? `<span class="${t.vence < hoy ? 'late' : ''}">${t.vence < hoy ? 'venció ' : 'vence '}${fechaCorta(t.vence)}</span>` : 'sin fecha', t.propiedad_id && esc(propNombre(t.propiedad_id))].filter(Boolean).join(' · '),
    puedeEditar ? `<button data-hecha="${t.id}">Hecha</button>` : ''), ev => ev.target.dataset.hecha ? marcarHecha(t) : abrirForm('tareas', t)]), 'Nada pendiente para hoy.');

  const seg = D.consultas.filter(c => consultaAbierta(c) && (c.etapa === 'nueva' || (c.proximo_fecha && c.proximo_fecha <= hoy)));
  lista($('#dConsultas'), seg.slice(0, 8).map(c => [itemHTML(esc(c.nombre),
    [c.etapa, c.proximo_paso && esc(c.proximo_paso), c.proximo_fecha && `<span class="${c.proximo_fecha < hoy ? 'late' : ''}">${fechaCorta(c.proximo_fecha)}</span>`, c.propiedad_id && esc(propNombre(c.propiedad_id))].filter(Boolean).join(' · '),
    c.telefono ? `<a class="btn" href="https://wa.me/${waNum(c.telefono)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">WhatsApp</a>` : ''), () => abrirForm('consultas', c)]), 'Ninguna consulta para seguir hoy.');

  const ren = D.publicaciones.filter(toca);
  lista($('#dRenovar'), ren.slice(0, 8).map(p => [itemHTML(esc(propNombre(p.propiedad_id)), `${p.canal} · publicada ${fechaCorta(p.publicada)}`,
    puedeEditar ? `<button data-ren="${p.id}">Renovada hoy</button>` : ''), ev => ev.target.dataset.ren ? renovar(p) : abrirForm('publicaciones', p)]), 'Nada para renovar.');

  const pa = D.pautas.filter(pautaVigente);
  const gasto = pa.reduce((s,a) => s + (Number(a.gasto)||0), 0), msj = pa.reduce((s,a) => s + (a.mensajes||0), 0);
  lista($('#dPautas'), pa.slice(0, 6).map(a => [itemHTML(esc(a.nombre), [a.presupuesto_diario && gs(a.presupuesto_diario)+'/día', a.fin && 'hasta '+fechaCorta(a.fin), a.mensajes != null && a.mensajes+' mensajes'].filter(Boolean).join(' · ')), () => abrirForm('pautas', a)]), 'No hay pautas activas.');
  if (pa.length) $('#dPautas').insertAdjacentHTML('beforeend', `<div class="muted" style="margin-top:8px">Gasto cargado: ${gs(gasto)} · ${msj} mensajes${msj ? ' · ' + gs(gasto/msj) + ' por mensaje' : ''}</div>`);

  const rev = props.filter(p => p.a_revisar && p.estado !== 'vendida');
  lista($('#dRevisar'), rev.slice(0, 6).map(p => [itemHTML(esc(p.titulo), esc(p.a_revisar)), () => edit(p)]), 'Todas las fichas están completas.');
  if (rev.length > 6) $('#dRevisar').insertAdjacentHTML('beforeend', `<div class="muted">y ${rev.length-6} más</div>`);

  const et = MODS.consultas.etapas;
  $('#dEmbudo').innerHTML = et.map(e => { const n = D.consultas.filter(c => c.etapa === e).length; return `<div class="item" style="cursor:default"><div class="grow">${e}</div><b>${n}</b></div>`; }).join('');
}
async function marcarHecha(t) {
  const { error } = await sb.from('tareas').update({ estado:'hecha' }).eq('id', t.id);
  if (error) return toast('No se guardó: ' + error.message);
  t.estado = 'hecha'; toast('Tarea hecha'); pintarBadges(); refrescar();
}
async function renovar(p) {
  const { error } = await sb.from('publicaciones').update({ publicada: hoyISO() }).eq('id', p.id);
  if (error) return toast('No se guardó: ' + error.message);
  p.publicada = hoyISO(); toast('Marcada como renovada hoy'); pintarBadges(); refrescar();
}
function refrescar() { if (!$('#vEdit').classList.contains('hidden')) return pintarRelacion(); ir(vista); }
$$('[data-nuevo]').forEach(b => b.onclick = () => abrirForm(b.dataset.nuevo, null));

// ---------- propiedades ----------
function render() {
  const q = $('#q').value.trim().toLowerCase(), e = $('#fEstado').value, t = $('#fTipo').value, r = $('#fRev').checked;
  const f = props.filter(p => (!e || p.estado===e) && (!t || p.tipo===t) && (!r || p.a_revisar) &&
    (!q || [p.titulo,p.zona,p.captador,p.dueno].join(' ').toLowerCase().includes(q)));
  $('#count').textContent = f.length + ' de ' + props.length + ' propiedades';
  $('#list').innerHTML = '';
  f.forEach(p => {
    const d = document.createElement('div'); d.className='row'; d.tabIndex=0;
    const img = p.fotos?.[0] ? `<img loading="lazy" src="${esc(p.fotos[0])}" alt="">` : '<div class="noimg"></div>';
    const pubs = D.publicaciones.filter(x => x.propiedad_id === p.id && x.estado === 'activa').map(x => x.canal);
    d.innerHTML = `${img}<div><div class="t"></div><div class="s"></div>${p.a_revisar?'<div class="warn">A revisar</div>':''}</div><span class="pill ${p.estado}">${p.estado}</span>`;
    d.querySelector('.t').textContent = p.titulo;
    d.querySelector('.s').textContent = [p.tipo, p.zona, precioTxt(p), pubs.length && 'En: ' + pubs.join(', ')].filter(Boolean).join(' · ');
    d.onclick = () => edit(p); d.onkeydown = ev => ev.key==='Enter' && edit(p);
    $('#list').appendChild(d);
  });
}
const F = ['titulo','tipo','zona','moneda','precio_total','precio_por_unidad','unidad_precio','superficie','superficie_unidad','lat','lng','maps_url','descripcion','captador','dueno','notas_internas','a_revisar'];
const NUMS = ['precio_total','precio_por_unidad','superficie','lat','lng'];
function edit(p) {
  cur = p || null;
  F.forEach(k => { const v = p?.[k]; $('#'+k).value = v == null ? '' : (['precio_total','precio_por_unidad'].includes(k) ? fmt(v) : v); });
  if (!p) { $('#tipo').value='Casa'; $('#moneda').value='USD'; }
  $('#consultar').checked = !!p?.consultar;
  setEstado(p?.estado || 'disponible');
  curFotos = [...(p?.fotos || [])]; drawFotos(); calcTotal();
  $('#revAlert').classList.toggle('hidden', !p?.a_revisar); $('#revAlert').textContent = p?.a_revisar ? 'A revisar: ' + p.a_revisar : '';
  $('#editMeta').textContent = p ? 'Última edición: ' + new Date(p.editado).toLocaleString('es-PY') : 'Propiedad nueva';
  $('#bGen').disabled = $('#bLink').disabled = !p;
  $$('#fEdit input, #fEdit select, #fEdit textarea').forEach(i => i.disabled = !puedeEditar);
  $$('#estados button').forEach(b => b.disabled = !puedeEditar);
  pintarRelacion();
  show('vEdit');
}
function pintarRelacion() {
  const box = $('#relacion'); box.classList.toggle('hidden', !cur); if (!cur) return;
  const pubs = D.publicaciones.filter(x => x.propiedad_id === cur.id), cons = D.consultas.filter(x => x.propiedad_id === cur.id), tar = D.tareas.filter(x => x.propiedad_id === cur.id && tareaAbierta(x));
  $('#relTxt').textContent = `${pubs.filter(x=>x.estado==='activa').length} publicaciones activas · ${cons.length} consultas · ${tar.length} tareas pendientes`;
  const items = [
    ...pubs.map(x => [`<b>${esc(x.canal)}</b> · ${x.estado} · publicada ${fecha(x.publicada)}${toca(x) ? ' · <span class="late">renovar</span>' : ''}`, () => abrirForm('publicaciones', x)]),
    ...cons.map(x => [`<b>Consulta:</b> ${esc(x.nombre)} · ${x.etapa}`, () => abrirForm('consultas', x)]),
    ...tar.map(x => [`<b>Tarea:</b> ${esc(x.titulo)}${x.vence ? ' · ' + fechaCorta(x.vence) : ''}`, () => abrirForm('tareas', x)]),
  ];
  lista($('#relList'), items.map(([h,fn]) => [`<div class="grow s" style="font-size:14px">${h}</div>`, fn]), '');
}
$$('[data-rel]').forEach(b => b.onclick = () => abrirForm(b.dataset.rel, null, { propiedad_id: cur.id, ...(b.dataset.rel === 'pautas' ? { nombre: cur.titulo } : {}) }));
function setEstado(e) { curEstado = e; $$('#estados button').forEach(b => b.setAttribute('aria-pressed', b.dataset.e===e)); }
$$('#estados button').forEach(b => b.onclick = () => setEstado(b.dataset.e));
function calcTotal() {
  const p = { precio_total: num($('#precio_total').value), precio_por_unidad: num($('#precio_por_unidad').value), unidad_precio: $('#unidad_precio').value, superficie: num($('#superficie').value), superficie_unidad: $('#superficie_unidad').value, moneda: $('#moneda').value };
  const t = p.precio_total == null ? totalDe(p) : null;
  $('#totalCalc').textContent = t != null ? 'Precio total calculado: ' + mon(p.moneda) + fmt(t) : (p.precio_por_unidad != null && p.precio_total == null && p.unidad_precio !== p.superficie_unidad ? 'Para calcular el total, la superficie tiene que estar en la misma unidad que el precio.' : '');
}
['#precio_total','#precio_por_unidad','#unidad_precio','#superficie','#superficie_unidad','#moneda'].forEach(s => $(s).addEventListener('input', calcTotal));
function drawFotos() {
  const w = $('#photos'); w.innerHTML = '';
  curFotos.forEach((u,i) => {
    const d = document.createElement('div'); d.className='ph';
    d.innerHTML = `<img src="${esc(u)}" alt="">${i===0?'<span class="tag">Portada</span>':''}` + (puedeEditar ? `<div class="acts"><button type="button" data-a="l" ${i===0?'disabled':''}>←</button><button type="button" data-a="r" ${i===curFotos.length-1?'disabled':''}>→</button><button type="button" class="danger" data-a="x">Quitar</button></div>` : '');
    d.querySelectorAll('button').forEach(b => b.onclick = () => {
      const a = b.dataset.a;
      if (a==='x') curFotos.splice(i,1);
      else { const j = a==='l' ? i-1 : i+1; [curFotos[i],curFotos[j]] = [curFotos[j],curFotos[i]]; }
      drawFotos();
    });
    w.appendChild(d);
  });
}
async function shrink(file) {
  const img = await createImageBitmap(file); const max = 1600, k = Math.min(1, max/Math.max(img.width,img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width*k); c.height = Math.round(img.height*k);
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  return new Promise(r => c.toBlob(r,'image/jpeg',0.85));
}
$('#upload').onchange = async ev => {
  const files = [...ev.target.files]; if (!files.length) return;
  const base = cur?.id || slug($('#titulo').value || 'propiedad');
  for (const [n,f] of files.entries()) {
    $('#upMsg').textContent = `Subiendo ${n+1} de ${files.length}…`;
    const path = `${base}/${Date.now()}-${n}.jpg`;
    const { error } = await sb.storage.from('fotos').upload(path, await shrink(f), { contentType:'image/jpeg' });
    if (error) { $('#upMsg').textContent = 'Error al subir: ' + error.message; return; }
    curFotos.push(sb.storage.from('fotos').getPublicUrl(path).data.publicUrl); drawFotos();
  }
  $('#upMsg').textContent = 'Fotos subidas. Acordate de guardar.'; ev.target.value = '';
};
$('#maps_url').onchange = () => {
  const m = $('#maps_url').value.match(/@?(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/);
  if (m && !$('#lat').value) { $('#lat').value = m[1]; $('#lng').value = m[2]; }
};
$('#fEdit').onsubmit = async ev => {
  ev.preventDefault(); if (!puedeEditar) return; $('#bSave').disabled = true;
  const row = {}; F.forEach(k => { const v = $('#'+k).value.trim(); row[k] = NUMS.includes(k) ? num(v) : (v || null); });
  row.consultar = $('#consultar').checked; row.estado = curEstado; row.fotos = curFotos;
  if (!row.moneda) row.moneda = 'USD';
  let res;
  if (cur) res = await sb.from('propiedades').update(row).eq('id', cur.id).select().single();
  else {
    let id = slug(row.titulo); if (props.some(p => p.id===id)) id += '-' + Date.now().toString(36).slice(-4);
    res = await sb.from('propiedades').insert({ ...row, id, orden: 0 }).select().single();
  }
  $('#bSave').disabled = false;
  if (res.error) return toast('No se guardó: ' + res.error.message);
  toast('Guardado. El catálogo ya muestra el cambio.');
  await cargarTodo(); ir('props');
};
$('#bNew').onclick = () => edit(null);
$('#bBack').onclick = $('#bCancel').onclick = () => ir('props');
$('#bLink').onclick = () => copiar(CATALOGO + '#p=' + encodeURIComponent(cur.id), 'Link de la ficha copiado');
['#q','#fEstado','#fTipo','#fRev'].forEach(s => $(s).addEventListener('input', render));

// ---------- módulos genéricos ----------
const OPC = {
  canal: ['Marketplace','InfoCasas','Clasipar','Instagram','Facebook','Estado de WhatsApp','Otro'],
  origen: ['WhatsApp','Marketplace','Instagram','Facebook','InfoCasas','Clasipar','Pauta','Referido','Oficina','Otro'],
};
const MODS = {
  tareas: {
    titulo: 'Tareas', uno: 'tarea', abierta: tareaAbierta, estadoK: 'estado', etapas: ['pendiente','en curso','hecha'],
    campos: [
      { k:'titulo', l:'Qué hay que hacer', req:true, full:true },
      { k:'responsable', l:'Responsable', t:'persona' },
      { k:'vence', l:'Fecha límite', t:'date' },
      { k:'prioridad', l:'Prioridad', t:'sel', o:['normal','alta'] },
      { k:'estado', l:'Estado', t:'sel', o:['pendiente','en curso','hecha'] },
      { k:'propiedad_id', l:'Propiedad (opcional)', t:'prop', full:true },
      { k:'detalle', l:'Detalle', t:'area', full:true },
    ],
    orden: (a,b) => (a.estado==='hecha') - (b.estado==='hecha') || (a.vence||'9').localeCompare(b.vence||'9'),
    fila: t => ({ t: t.titulo, s: [t.responsable, t.vence && ((tareaVencida(t) ? '⚠ venció ' : 'vence ') + fecha(t.vence)), t.propiedad_id && propNombre(t.propiedad_id), t.prioridad==='alta' && 'prioridad alta'].filter(Boolean).join(' · '), pill: t.estado, late: tareaVencida(t),
      acc: t.estado !== 'hecha' ? [['Hecha', () => marcarHecha(t)]] : [] }),
  },
  consultas: {
    titulo: 'Consultas', uno: 'consulta', abierta: consultaAbierta, estadoK: 'etapa', etapas: ['nueva','contactado','visita','negociación','cerrada','perdida'],
    campos: [
      { k:'nombre', l:'Nombre', req:true },
      { k:'telefono', l:'Teléfono', inputmode:'tel' },
      { k:'propiedad_id', l:'Propiedad que le interesa', t:'prop', full:true },
      { k:'origen', l:'De dónde vino', t:'sel', o:OPC.origen, vacio:true },
      { k:'etapa', l:'Etapa', t:'sel', o:['nueva','contactado','visita','negociación','cerrada','perdida'] },
      { k:'presupuesto', l:'Presupuesto / qué busca', full:true },
      { k:'proximo_paso', l:'Próximo paso' },
      { k:'proximo_fecha', l:'Fecha del próximo paso', t:'date' },
      { k:'responsable', l:'Responsable', t:'persona' },
      { k:'notas', l:'Notas', t:'area', full:true },
    ],
    orden: (a,b) => (a.proximo_fecha||'9').localeCompare(b.proximo_fecha||'9'),
    fila: c => ({ t: c.nombre, s: [c.propiedad_id && propNombre(c.propiedad_id), c.origen, c.proximo_paso && (c.proximo_paso + (c.proximo_fecha ? ' (' + fechaCorta(c.proximo_fecha) + ')' : '')), c.responsable].filter(Boolean).join(' · '), pill: c.etapa,
      late: consultaAbierta(c) && c.proximo_fecha && c.proximo_fecha < hoyISO(),
      link: c.telefono && ['WhatsApp', 'https://wa.me/' + waNum(c.telefono) + '?text=' + encodeURIComponent('Hola ' + c.nombre.split(' ')[0] + ', te escribo de 3M Consultora' + (c.propiedad_id ? ' por ' + propNombre(c.propiedad_id) : '') + '.')] }),
  },
  publicaciones: {
    titulo: 'Publicaciones', uno: 'publicación', abierta: p => p.estado !== 'dada de baja', estadoK: 'canal', etapas: OPC.canal,
    campos: [
      { k:'propiedad_id', l:'Propiedad', t:'prop', req:true, full:true },
      { k:'canal', l:'Dónde', t:'sel', o:OPC.canal },
      { k:'estado', l:'Estado', t:'sel', o:['activa','pausada','dada de baja'] },
      { k:'publicada', l:'Publicada o renovada el', t:'date', def: hoyISO },
      { k:'renovar_cada', l:'Renovar cada (días)', t:'int', def: () => 7 },
      { k:'link', l:'Link', full:true, type:'url' },
      { k:'notas', l:'Notas', t:'area', full:true },
    ],
    orden: (a,b) => (proximaRenov(a)||'9').localeCompare(proximaRenov(b)||'9'),
    fila: p => ({ t: propNombre(p.propiedad_id), s: [p.canal, 'publicada ' + fecha(p.publicada), proximaRenov(p) && 'renovar ' + fecha(proximaRenov(p))].filter(Boolean).join(' · '), pill: p.estado, late: toca(p),
      acc: p.estado === 'activa' && p.renovar_cada ? [['Renovada hoy', () => renovar(p)]] : [], link: p.link && ['Abrir', p.link] }),
  },
  pautas: {
    titulo: 'Pautas', uno: 'pauta', abierta: pautaVigente, estadoK: 'estado', etapas: ['activa','pausada','terminada'],
    campos: [
      { k:'nombre', l:'Nombre de la pauta', req:true, full:true },
      { k:'propiedad_id', l:'Propiedad', t:'prop', full:true },
      { k:'inicio', l:'Inicio', t:'date', def: hoyISO },
      { k:'fin', l:'Fin', t:'date' },
      { k:'presupuesto_diario', l:'Presupuesto diario (Gs.)', t:'money', def: () => 12750 },
      { k:'gasto', l:'Gastado hasta hoy (Gs.)', t:'money' },
      { k:'mensajes', l:'Mensajes recibidos', t:'int' },
      { k:'estado', l:'Estado', t:'sel', o:['activa','pausada','terminada'] },
      { k:'notas', l:'Notas', t:'area', full:true },
    ],
    orden: (a,b) => (b.inicio||'').localeCompare(a.inicio||''),
    fila: a => { const dias = a.fin ? Math.round((new Date(a.fin) - new Date(a.inicio)) / 864e5) + 1 : null;
      return { t: a.nombre, s: [fecha(a.inicio) + (a.fin ? ' al ' + fecha(a.fin) : ''), a.presupuesto_diario && gs(a.presupuesto_diario) + '/día' + (dias ? ' (total ' + gs(a.presupuesto_diario*dias) + ')' : ''), a.gasto != null && 'gastado ' + gs(a.gasto), a.mensajes != null && a.mensajes + ' mensajes', a.gasto && a.mensajes ? gs(a.gasto/a.mensajes) + '/mensaje' : ''].filter(Boolean).join(' · '),
        pill: a.estado, late: a.estado === 'activa' && a.fin && a.fin < hoyISO() }; },
  },
};
let modK = null, modFiltro = '';
function abrirModulo(k) {
  if (modK !== k) { modFiltro = ''; $('#mq').value = ''; }
  modK = k; const M = MODS[k];
  $('#modTitulo').textContent = M.titulo; $('#bModNew').textContent = '+ Nueva ' + M.uno;
  if (['consultas','tareas'].includes(k)) $('#bModNew').textContent = (k === 'tareas' ? '+ Nueva tarea' : '+ Nueva consulta');
  const resp = $('#mResp'); const keep = resp.value;
  resp.innerHTML = '<option value="">Todo el equipo</option>' + D.equipo.map(e => `<option>${esc(e.nombre)}</option>`).join('');
  resp.value = keep; resp.classList.toggle('hidden', !M.campos.some(c => c.k === 'responsable'));
  pintarModulo();
}
function pintarModulo() {
  const M = MODS[modK], data = D[modK], q = $('#mq').value.trim().toLowerCase(), r = $('#mResp').value, todo = $('#mTodo').checked;
  $('#modEtapas').innerHTML = M.etapas.map(e => `<div class="kpi" role="button" data-e="${esc(e)}" aria-pressed="${modFiltro===e}"><b>${data.filter(x => x[M.estadoK]===e).length}</b><span>${esc(e)}</span></div>`).join('');
  $$('#modEtapas .kpi').forEach(k => k.onclick = () => { modFiltro = modFiltro === k.dataset.e ? '' : k.dataset.e; pintarModulo(); });
  const f = data.filter(x => (modFiltro ? x[M.estadoK] === modFiltro : (todo || M.abierta(x))) && (!r || x.responsable === r) &&
    (!q || JSON.stringify(x).toLowerCase().includes(q) || propNombre(x.propiedad_id).toLowerCase().includes(q))).sort(M.orden);
  $('#modCount').textContent = f.length + ' de ' + data.length;
  const L = $('#modList'); L.innerHTML = f.length ? '' : `<div class="empty">No hay ${M.titulo.toLowerCase()} para mostrar.</div>`;
  f.forEach(x => {
    const v = M.fila(x), d = document.createElement('div'); d.className = 'row r2'; d.tabIndex = 0;
    d.innerHTML = `<div><div class="t"></div><div class="s ${v.late ? 'late' : ''}"></div></div><div class="acts"></div>`;
    d.querySelector('.t').textContent = v.t; d.querySelector('.s').textContent = v.s;
    const a = d.querySelector('.acts');
    if (v.link) { const l = document.createElement('a'); l.className = 'btn'; l.href = v.link[1]; l.target = '_blank'; l.rel = 'noopener'; l.textContent = v.link[0]; l.onclick = e => e.stopPropagation(); a.appendChild(l); }
    if (puedeEditar) (v.acc || []).forEach(([txt, fn]) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = e => { e.stopPropagation(); fn(); }; a.appendChild(b); });
    a.insertAdjacentHTML('beforeend', `<span class="pill ${esc(v.pill).replace(/ /g,'-')}" data-v="${esc(v.pill)}">${esc(v.pill)}</span>`);
    d.onclick = () => abrirForm(modK, x); d.onkeydown = e => e.key === 'Enter' && abrirForm(modK, x);
    L.appendChild(d);
  });
}
['#mq','#mResp','#mTodo'].forEach(s => $(s).addEventListener('input', pintarModulo));
$('#bModNew').onclick = () => abrirForm(modK, null);

// Formulario en ventana
let fk = null, fx = null;
function abrirForm(k, x, pre = {}) {
  fk = k; fx = x; const M = MODS[k];
  $('#dlgTitulo').textContent = (x ? 'Editar ' : 'Nueva ') + M.uno;
  const propOpts = '<option value="">—</option>' + props.slice().sort((a,b) => a.titulo.localeCompare(b.titulo,'es')).map(p => `<option value="${esc(p.id)}">${esc(p.titulo)}</option>`).join('');
  $('#dlgCampos').innerHTML = M.campos.map(c => {
    const id = 'f_' + c.k, req = c.req ? ' required' : '', cls = c.full ? ' class="full"' : '';
    let inp;
    if (c.t === 'sel') inp = `<select id="${id}"${req}>${c.vacio ? '<option value="">—</option>' : ''}${c.o.map(o => `<option>${esc(o)}</option>`).join('')}</select>`;
    else if (c.t === 'prop') inp = `<select id="${id}"${req}>${propOpts}</select>`;
    else if (c.t === 'persona') inp = `<input id="${id}" list="dlPersonas" autocomplete="off">`;
    else if (c.t === 'area') inp = `<textarea id="${id}" style="min-height:80px"></textarea>`;
    else if (c.t === 'date') inp = `<input id="${id}" type="date"${req}>`;
    else if (c.t === 'money' || c.t === 'int') inp = `<input id="${id}" inputmode="numeric"${req}>`;
    else inp = `<input id="${id}" type="${c.type||'text'}"${c.inputmode ? ` inputmode="${c.inputmode}"` : ''}${req}>`;
    return `<div${cls}><label for="${id}">${esc(c.l)}</label>${inp}</div>`;
  }).join('') + `<datalist id="dlPersonas">${D.equipo.map(e => `<option>${esc(e.nombre)}</option>`).join('')}</datalist>`;
  M.campos.forEach(c => {
    let v = x ? x[c.k] : (pre[c.k] ?? (c.def ? c.def() : (c.k === 'responsable' ? yo.nombre : null)));
    if (c.t === 'money' && v != null) v = fmt(v);
    $('#f_' + c.k).value = v ?? (c.t === 'sel' && !c.vacio ? c.o[0] : '');
    $('#f_' + c.k).disabled = !puedeEditar;
  });
  $('#dlgBorrar').classList.toggle('hidden', !x || !puedeEditar);
  $('#dlg').showModal();
}
$('#dlgCerrar').onclick = () => $('#dlg').close();
$('#fDlg').onsubmit = async ev => {
  ev.preventDefault(); if (!puedeEditar) return;
  const M = MODS[fk], row = {};
  M.campos.forEach(c => { const v = $('#f_' + c.k).value.trim(); row[c.k] = (c.t === 'money' || c.t === 'int') ? num(v) : (v || null); });
  $('#dlgGuardar').disabled = true;
  const res = fx ? await sb.from(fk).update(row).eq('id', fx.id).select().single() : await sb.from(fk).insert(row).select().single();
  $('#dlgGuardar').disabled = false;
  if (res.error) return toast('No se guardó: ' + res.error.message);
  if (fx) Object.assign(fx, res.data); else D[fk].unshift(res.data);
  $('#dlg').close(); toast('Guardado'); pintarBadges(); refrescar();
};
$('#dlgBorrar').onclick = async () => {
  if (!fx || !confirm('¿Borrar esta ' + MODS[fk].uno + '? No se puede deshacer.')) return;
  const { error } = await sb.from(fk).delete().eq('id', fx.id);
  if (error) return toast('No se borró: ' + error.message);
  D[fk] = D[fk].filter(x => x !== fx); $('#dlg').close(); toast('Borrado'); pintarBadges(); refrescar();
};

// ---------- equipo ----------
function pintarEquipo() {
  $('#eqList').innerHTML = D.equipo.map(e => `<div class="row r2" style="cursor:default"><div><div class="t">${esc(e.nombre)}</div><div class="s">${esc(e.correo || '')}</div></div><span class="pill">${esc(e.rol)}</span></div>`).join('') || '<div class="empty">Sin datos.</div>';
  $('#eqAyuda').classList.toggle('hidden', yo.rol !== 'admin');
}

// ---------- generador de contenido ----------
let genFoto = 0;
const imgCache = {};
function cargarImg(url) {
  if (!imgCache[url]) imgCache[url] = new Promise((ok, mal) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = mal; i.src = url; });
  return imgCache[url];
}
function abrirGen() {
  if (!cur) return; genFoto = 0;
  $('#genTitulo').textContent = cur.titulo;
  $('#genFotos').innerHTML = (cur.fotos || []).map((u,i) => `<img src="${esc(u)}" data-i="${i}" aria-pressed="${i===0}" alt="Foto ${i+1}">`).join('') || '<span class="muted">Esta propiedad no tiene fotos: subí al menos una en la ficha.</span>';
  $$('#genFotos img').forEach(im => im.onclick = () => { genFoto = +im.dataset.i; $$('#genFotos img').forEach(x => x.setAttribute('aria-pressed', x === im)); dibujar(); });
  textos(); show('vGen'); dibujar();
}
function wrap(ctx, text, maxW, maxLines) {
  const words = text.split(/\s+/), lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines-1] = lines[maxLines-1].replace(/\s*\S*$/, '') + '…'; }
  return lines;
}
async function dibujar() {
  await Promise.all([document.fonts.load('400 60px Outfit'), document.fonts.load('600 24px Manrope'), document.fonts.load('500 24px Manrope')]);
  let img = null; const url = cur.fotos?.[genFoto];
  if (url) try { img = await cargarImg(url); } catch (e) { toast('No se pudo cargar la foto'); }
  pieza($('#cvSq'), img, false); pieza($('#cvV'), img, true);
}
function pieza(cv, img, vertical) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, p = cur;
  ctx.fillStyle = '#141b28'; ctx.fillRect(0,0,W,H);
  if (img) { const k = Math.max(W/img.width, H/img.height), w = img.width*k, h = img.height*k; ctx.drawImage(img, (W-w)/2, (H-h)/2, w, h); }
  // velo suave abajo y a la izquierda para leer el texto
  let g = ctx.createLinearGradient(0, H*0.38, 0, H); g.addColorStop(0,'rgba(12,16,24,0)'); g.addColorStop(1,'rgba(12,16,24,.86)'); ctx.fillStyle = g; ctx.fillRect(0,0,W,H);
  g = ctx.createLinearGradient(0,0,W*0.75,0); g.addColorStop(0,'rgba(12,16,24,.35)'); g.addColorStop(1,'rgba(12,16,24,0)'); ctx.fillStyle = g; ctx.fillRect(0,0,W,H);
  const M = 76, maxW = W * (vertical ? 0.80 : 0.66), baseY = vertical ? H - 300 : H - M;
  const tit = p.titulo || '';
  // bloque de abajo hacia arriba
  ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = '0px';
  const datos = [p.tipo, supTxt(p)].filter(Boolean).join(' · ');
  let y = baseY;
  ctx.font = `500 ${vertical ? 30 : 26}px Manrope`; ctx.fillStyle = 'rgba(255,255,255,.72)';
  if (datos) { ctx.fillText(datos, M, y); y -= vertical ? 58 : 50; }
  ctx.font = `600 ${vertical ? 40 : 34}px Manrope`; ctx.fillStyle = '#dcc79f';
  ctx.fillText(precioTxt(p), M, y); y -= vertical ? 82 : 70;
  ctx.font = `400 ${vertical ? 66 : 56}px Outfit`; ctx.fillStyle = '#ffffff';
  const lines = wrap(ctx, tit, maxW, 3), lh = vertical ? 76 : 64;
  for (let i = lines.length - 1; i >= 0; i--) { ctx.fillText(lines[i], M, y); y -= lh; }
  y += lh - (vertical ? 70 : 60);
  ctx.fillStyle = '#b8955a'; ctx.fillRect(M, y, 56, 2); y -= 26;
  ctx.font = `600 ${vertical ? 24 : 21}px Manrope`; ctx.letterSpacing = '4px'; ctx.fillStyle = 'rgba(255,255,255,.78)';
  ctx.fillText((ciudad(p.zona) || 'Paraguay').toUpperCase(), M, y); ctx.letterSpacing = '0px';
  if (p.estado === 'vendida' || p.estado === 'reservada') {
    const t = p.estado.toUpperCase(); ctx.font = '600 22px Manrope'; ctx.letterSpacing = '4px';
    const w = ctx.measureText(t).width + 40, top = vertical ? 180 : M;
    ctx.fillStyle = 'rgba(12,16,24,.7)'; ctx.fillRect(M, top, w, 50); ctx.fillStyle = '#fff'; ctx.fillText(t, M + 20, top + 33); ctx.letterSpacing = '0px';
  }
}
function textos() {
  const p = cur, pr = precioTxt(p, true), z = p.zona || '', sup = supTxt(p), c = ciudad(z);
  const desc = (p.descripcion || '').trim();
  const link = CATALOGO + '#p=' + encodeURIComponent(p.id);
  $('#tMkt').value = [p.titulo, '', z && '📍 ' + z, '💰 ' + pr, sup && '📐 Superficie: ' + sup, '', desc, '', 'Escribinos por mensaje para más información o para coordinar una visita.']
    .filter(l => l !== false && l != null).join('\n').replace(/\n{3,}/g,'\n\n').trim();
  const corto = desc.length > 280 ? desc.slice(0, 280).replace(/\s+\S*$/, '') + '…' : desc;
  const tags = ['#3MConsultora', '#inmobiliaria', '#Paraguay', p.tipo && '#' + p.tipo.toLowerCase() + 'enventa', c && '#' + c.normalize('NFD').replace(/[̀-ͯ\s.]/g,'')].filter(Boolean).join(' ');
  $('#tCap').value = [p.titulo, [c, pr].filter(Boolean).join(' · '), '', corto, '', 'Consultas por mensaje directo.', '', tags].join('\n').replace(/\n{3,}/g,'\n\n').trim();
  let h = `${p.tipo || 'Propiedad'} en ${c || 'venta'} · ${precioTxt(p)}. Escribinos y coordinamos una visita.`;
  if (h.length > 120) h = `${p.tipo || 'Propiedad'} en ${c} · ${precioTxt(p)}. Escribinos.`;
  $('#tHis').value = h.slice(0, 120); $('#hisN').textContent = '(' + $('#tHis').value.length + ')';
  $('#tWa').value = `Hola, te paso esta propiedad que puede interesarte: ${p.titulo}${z ? ' (' + z + ')' : ''}, ${pr}.\nFotos y ubicación: ${link}`;
}
$('#tHis').addEventListener('input', () => $('#hisN').textContent = '(' + $('#tHis').value.length + ')');
async function copiar(t, msg) { try { await navigator.clipboard.writeText(t); toast(msg || 'Copiado'); } catch (e) { toast('No se pudo copiar'); } }
$$('[data-cp]').forEach(b => b.onclick = () => copiar($('#' + b.dataset.cp).value));
const nombreArchivo = (cv) => slug(cur.titulo) + (cv.id === 'cvV' ? '-vertical' : '-cuadrado') + '.png';
$$('[data-dl]').forEach(b => b.onclick = () => { const cv = $('#' + b.dataset.dl); cv.toBlob(bl => { const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = nombreArchivo(cv); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png'); });
$$('[data-sh]').forEach(b => b.onclick = () => { const cv = $('#' + b.dataset.sh); cv.toBlob(async bl => {
  const f = new File([bl], nombreArchivo(cv), { type:'image/png' });
  if (navigator.canShare?.({ files:[f] })) { try { await navigator.share({ files:[f], text: $('#tCap').value }); } catch (e) {} }
  else toast('Este dispositivo no permite compartir: usá Descargar');
}, 'image/png'); });
$('#bGen').onclick = abrirGen;
$('#bGenBack').onclick = () => show('vEdit');

// ---------- login ----------
$('#fLogin').onsubmit = async ev => {
  ev.preventDefault(); $('#loginErr').textContent = ''; $('#bLogin').disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email: $('#email').value.trim(), password: $('#clave').value });
  $('#bLogin').disabled = false;
  if (!error) { $('#clave').value = ''; return boot(); }
  const t = (error.message || '') + ' ' + (error.status || '') + ' ' + (error.code || '');
  $('#loginErr').textContent = /invalid|credentials|400/i.test(t) ? 'Correo o contraseña incorrectos. Si no tenés contraseña, pedísela al administrador.'
    : /confirm/i.test(t) ? 'Tu usuario todavía no está activado. Pedíselo al administrador.'
    : /rate|429|too many/i.test(t) ? 'Demasiados intentos seguidos. Esperá unos minutos.'
    : 'No se pudo entrar: ' + (error.message || 'error desconocido') + '.';
};
// Alternativa: link por correo (cuenta para el límite de correos por hora de Supabase)
$('#bLink').onclick = async () => {
  const email = $('#email').value.trim();
  if (!email) { $('#loginErr').textContent = 'Escribí tu correo arriba y volvé a tocar acá.'; return; }
  $('#bLink').disabled = true;
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } });
  $('#bLink').disabled = false;
  let msg = 'Listo: revisá tu correo (y la carpeta de spam) y tocá el link para entrar. Adentro podés poner una contraseña nueva en "Mi contraseña".';
  if (error) {
    const t = (error.message || '') + ' ' + (error.status || '') + ' ' + (error.code || '');
    if (/rate|429|too many|security purposes/i.test(t)) msg = 'Se mandaron muchos correos seguidos. Esperá unos minutos y probá de nuevo (tocá una sola vez).';
    else if (/not allowed|signups|not found|422/i.test(t)) msg = 'Ese correo no está habilitado o no está activado. Pedile acceso al administrador.';
    else msg = 'No pudimos mandar el link: ' + (error.message || 'error desconocido') + '.';
  }
  $('#loginErr').textContent = msg;
};
// Cambiar la contraseña propia
$('#bClave').onclick = () => { $('#c1').value = $('#c2').value = ''; $('#claveErr').textContent = ''; $('#dlgClave').showModal(); };
$('#claveCerrar').onclick = () => $('#dlgClave').close();
$('#fClave').onsubmit = async ev => {
  ev.preventDefault();
  if ($('#c1').value !== $('#c2').value) { $('#claveErr').textContent = 'Las dos contraseñas no coinciden.'; return; }
  $('#claveGuardar').disabled = true;
  const { error } = await sb.auth.updateUser({ password: $('#c1').value });
  $('#claveGuardar').disabled = false;
  if (error) { $('#claveErr').textContent = 'No se pudo cambiar: ' + error.message; return; }
  $('#dlgClave').close(); toast('Contraseña cambiada');
};
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' && !$('#vLogin').classList.contains('hidden')) boot(); });
$('#bOut').onclick = async () => { await sb.auth.signOut(); show('vLogin'); };

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
boot();
