// Rellenar y firmar el impreso de la Federación en el móvil. Todo pasa en el aparato: la página no manda nada a ningún sitio.
// impreso.js dice qué campos hay, qué texto se acepta y dónde va cada cosa en el papel (en puntos, desde arriba a la izquierda)
{
const $ = id => document.getElementById(id), hacer = (tag, mas = {}, ...dentro) => { const e = Object.assign(document.createElement(tag), mas); e.append(...dentro); return e; };
const {CAMPOS, REPRESENTANTE, CASILLAS, ANEXO, HOJAS, colocar} = IMPRESO, valores = {}, trazos = {suya: [], rep: []};
const dniBien = t => { const m = /^([XYZ]?)(\d{7,8})([A-Z])$/.exec(t.toUpperCase().replace(/[\s.-]/g, '')); return !!m && 'TRWAGMYFPDXBNJZSQVHLCKE'[+((m[1] ? 'XYZ'.indexOf(m[1]) : '') + m[2]) % 23] === m[3]; };
const edad = iso => { const [a, m, d] = iso.split('-').map(Number), h = new Date(); return h.getFullYear() - a - (h.getMonth() + 1 < m || (h.getMonth() + 1 === m && h.getDate() < d) ? 1 : 0); };
const REGLAS = {
  dni: v => dniBien(v) || 'Ese DNI o NIE no está bien: revisa los números y la letra', nacido: v => (edad(v) >= 0 && edad(v) < 110) || 'Revisa la fecha', cp: v => /^\d{5}$/.test(v) || 'Son cinco cifras',
  tel: v => v.replace(/\D/g, '').length >= 9 || 'Faltan cifras', email: v => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) || 'Ese correo no está bien'};
// El nombre y la licencia vienen en el enlace, detrás de la almohadilla (#n=…&l=…): esa parte el navegador no se la manda a la web
const delEnlace = () => { const q = new URLSearchParams(location.hash.slice(1)), l = q.get('l'); return {nombre: (q.get('n') ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 80), licencia: CAMPOS.find(c => c.id === 'licencia').opciones.includes(l) ? l : ''}; };
const PRUEBA = window.PRUEBA, puesto = PRUEBA?.puesto ?? delEnlace();
const menor = () => !!valores.nacido && edad(valores.nacido) < 18;

/* ---------- Los campos ---------- */
function campo(c) {
  c = {...c, valor: puesto[c.id] || c.valor};
  const e = c.opciones ? hacer('select') : hacer('input', {type: c.tipo || 'text'}); e.id = c.id; e.required = !c.libre;
  if (c.opciones) e.append(...(c.valor ? [] : [new Option('Elige', '')]), ...c.opciones.map(o => new Option(o, o)));
  for (const [k, v] of Object.entries({autocomplete: c.auto, inputmode: c.teclado, autocapitalize: c.mayus})) if (v) e.setAttribute(k, v);
  if (c.valor) e.value = valores[c.id] = c.valor; e.setAttribute('aria-describedby', 'e-' + c.id);
  e.addEventListener('input', () => { valores[c.id] = e.value.trim(); if (e.getAttribute('aria-invalid')) mirar(c); $('s-rep').hidden = $('b-rep').hidden = !menor(); if (menor()) limpio.rep(); });
  e.addEventListener('blur', () => e.value && mirar(c));
  return hacer('label', {className: 'campo ' + (c.ancho || '')}, c.nombre, e, hacer('span', {className: 'error', id: 'e-' + c.id}));
}
function mirar(c) { // null si está bien
  const v = valores[c.id] || '', mal = !v ? (c.libre ? null : 'Falta esto') : REGLAS[c.regla] && REGLAS[c.regla](v) !== true ? REGLAS[c.regla](v) : null;
  $('e-' + c.id).textContent = mal || ''; mal ? $(c.id).setAttribute('aria-invalid', 'true') : $(c.id).removeAttribute('aria-invalid'); return mal;
}

/* ---------- La firma ---------- */
const ALTO = 190, limpio = {};
function zona(quien, titulo) {
  const lienzo = hacer('canvas', {id: 'firma-' + quien}), pista = hacer('span', {className: 'pista', textContent: 'Firma aquí con el dedo'}), error = hacer('span', {className: 'error', id: 'e-firma-' + quien}), l = trazos[quien];
  lienzo.setAttribute('role', 'img'); lienzo.setAttribute('aria-label', titulo + ': recuadro para firmar con el dedo o con el ratón');
  const pintar = () => { const k = devicePixelRatio || 1, w = lienzo.clientWidth, h = lienzo.clientHeight; if (!w) return; if (lienzo.width !== Math.round(w * k)) { lienzo.width = Math.round(w * k); lienzo.height = Math.round(h * k); }
    const x = lienzo.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h); trazar(x, l, 0, 0, w, 2.4); pista.hidden = l.length > 0; };
  limpio[quien] = pintar; let va = null; const punto = e => { const r = lienzo.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width]; }; // las dos medidas, en anchos del recuadro
  lienzo.addEventListener('pointerdown', e => { if (va) return; va = [punto(e)]; l.push(va); lienzo.setPointerCapture(e.pointerId); error.textContent = ''; pintar(); });
  lienzo.addEventListener('pointermove', e => { if (!va) return; for (const x of e.getCoalescedEvents?.() ?? [e]) va.push(punto(x)); pintar(); });
  for (const t of ['pointerup', 'pointercancel']) lienzo.addEventListener(t, () => { va = null; });
  new ResizeObserver(pintar).observe(lienzo);
  const borrar = hacer('button', {type: 'button', className: 'menor', textContent: 'Borrar', onclick: () => { l.length = 0; pintar(); }});
  return hacer('div', {id: 'b-' + quien}, hacer('div', {className: 'sobre'}, hacer('b', {textContent: titulo}), borrar), hacer('div', {className: 'firma'}, lienzo, hacer('span', {className: 'guia'}), pista), error);
}
// La firma, en curvas suaves por el medio de cada dos puntos. x0, y0 y ancho: dónde y cómo de grande
function curvas(l, x0, y0, ancho) { return l.map(t => { const p = t.map(([a, b]) => [x0 + a * ancho, y0 + b * ancho]); if (p.length < 3) return [p[0], [p[0], [p[0][0] + .6, p[0][1] + .6]]]; const medio = i => [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2]; return [p[0], ...p.slice(1, -1).map((q, i) => [q, medio(i + 1)])]; }); }
function trazar(x, l, x0, y0, ancho, grosor) { x.strokeStyle = '#10246b'; x.lineWidth = grosor; x.lineCap = x.lineJoin = 'round'; for (const [ini, ...resto] of curvas(l, x0, y0, ancho)) { x.beginPath(); x.moveTo(...ini); for (const [q, f] of resto) x.quadraticCurveTo(...q, ...f); x.stroke(); } }
const largo = l => l.reduce((s, t) => s + t.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - t[i][0], p[1] - t[i][1]), 0), 0);
// La firma recortada y encajada en el hueco del papel
function encajar(l, h) { const xs = l.flat().map(p => p[0]), ys = l.flat().map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x || .01, a = Math.max(...ys) - y || .01, k = Math.min(h.ancho / w, h.alto / a); return {l: l.map(t => t.map(p => [p[0] - x, p[1] - y])), x: h.x + (h.ancho - w * k) / 2, y: h.y + (h.alto - a * k) / 2, k}; }

/* ---------- El papel: lo mismo en la pantalla y en el PDF ---------- */
let cuando = null, archivo = null; // archivo: el PDF ya hecho
const FOTOS = HOJAS.map(h => Object.assign(new Image(), {src: h.foto})); // desde el principio, para no pedir nada después
const cosas = () => colocar({...valores, menor: menor(), cuando}); // [{hoja, x, y, texto, cuerpo, max} o {hoja, x, y, cruz} o {hoja, x, y, ancho, alto, firma: 'suya' o 'rep'}]
const LETRA = 'Helvetica, Arial, sans-serif', AZUL = '#10246b';
// La hoja del club, al final y aparte del impreso: el mismo texto que enseña la página, para que quede por escrito con cada uno. mide(texto, cuerpo, negrita) da el ancho
const A4 = {ancho: 595.32, alto: 841.92}, ANCHO_LOGO = 200, logo = document.querySelector('header img');
function hojaClub(mide) {
  const l = [], x = 64, max = A4.ancho - 2 * x; let y = 64 + LOGO.alto * ANCHO_LOGO / LOGO.ancho + 40;
  const pon = (texto, cuerpo, tras, negrita = false) => { let fila = ''; const saca = () => { l.push({texto: fila, x, y, cuerpo, negrita, max}); y += cuerpo * 1.45; }; for (const p of texto.replace(/\s+/g, ' ').trim().split(' ')) { const mas = fila ? fila + ' ' + p : p; if (fila && mide(mas, cuerpo, negrita) > max) { saca(); fila = p; } else fila = mas; } saca(); y += tras; };
  pon('GE Otxola: para qué usa el club tus datos', 17, 8, true); pon('Esta hoja es del club y no forma parte del impreso de la Federación. Es la información que da la página donde se ha rellenado.', 10.5, 16);
  for (const p of $('club').children) pon(p.textContent, 11.5, 9);
  y += 14; pon('Persona informada: ' + valores.nombre, 11.5, 2); if (menor()) pon('Representante: ' + valores.rep_nombre, 11.5, 2); pon(`Fecha: ${cuando.getDate()} de ${MESES[cuando.getMonth()]} de ${cuando.getFullYear()}`, 11.5, 0); return l;
}
async function enPantalla() {
  $('hojas').replaceChildren(...await Promise.all(HOJAS.map(async (h, i) => {
    const im = FOTOS[i]; await im.decode().catch(() => { im.src = h.foto; return im.decode(); }); /* si no llegó, otra vez */ const l = hacer('canvas', {width: im.naturalWidth, height: im.naturalHeight}), x = l.getContext('2d'), k = im.naturalWidth / h.ancho; x.drawImage(im, 0, 0); x.scale(k, k); x.fillStyle = AZUL;
    for (const c of cosas()) if (c.hoja === i) { if (c.firma) { const e = encajar(trazos[c.firma], c); trazar(x, e.l, e.x, e.y, e.k, 1.1); } else if (c.cruz) { x.strokeStyle = AZUL; x.lineWidth = 1.4; const d = c.cruz / 2; x.beginPath(); x.moveTo(c.x - d, c.y - d); x.lineTo(c.x + d, c.y + d); x.moveTo(c.x + d, c.y - d); x.lineTo(c.x - d, c.y + d); x.stroke(); } else { x.font = `${c.cuerpo}px ${LETRA}`; const w = x.measureText(c.texto).width; if (c.max && w > c.max) x.font = `${c.cuerpo * c.max / w}px ${LETRA}`; x.fillText(c.texto, c.x, c.y); } }
    l.setAttribute('role', 'img'); l.setAttribute('aria-label', `Hoja ${i + 1} del impreso, rellena`); return hacer('figure', {}, l, hacer('figcaption', {textContent: `Hoja ${i + 1} de ${HOJAS.length}`}));
  })));
  const k = FOTOS[0].naturalWidth / A4.ancho, l = hacer('canvas', {width: FOTOS[0].naturalWidth, height: Math.round(A4.alto * k)}), x = l.getContext('2d'), tipo = (cuerpo, negrita) => { x.font = `${negrita ? 'bold ' : ''}${cuerpo}px ${LETRA}`; };
  x.fillStyle = '#fff'; x.fillRect(0, 0, l.width, l.height); x.scale(k, k); if (logo.naturalWidth) x.drawImage(logo, 64, 64, ANCHO_LOGO, ANCHO_LOGO * LOGO.alto / LOGO.ancho); x.fillStyle = '#14211f'; for (const c of hojaClub((t, cuerpo, negrita) => { tipo(cuerpo, negrita); return x.measureText(t).width; })) { tipo(c.cuerpo, c.negrita); x.fillText(c.texto, c.x, c.y, c.max); }
  l.setAttribute('role', 'img'); l.setAttribute('aria-label', 'Hoja del club: para qué usa GE Otxola tus datos, con tu nombre y la fecha'); $('hojas').append(hacer('figure', {}, l, hacer('figcaption', {textContent: 'Hoja del club, aparte del impreso'})));
}
async function pdf() {
  const {PDFDocument, StandardFonts, rgb, LineCapStyle} = PDFLib, doc = await IMPRESO.abrir(PDFDocument), letra = await doc.embedFont(StandardFonts.Helvetica), azul = rgb(16 / 255, 36 / 255, 107 / 255), hojas = doc.getPages(), escribible = t => [...t].filter(x => { try { letra.encodeText(x); return true; } catch { return false; } }).join('');
  for (const c of cosas()) { const p = hojas[c.hoja], H = p.getHeight(), raya = (x1, y1, x2, y2, g) => p.drawLine({start: {x: x1, y: H - y1}, end: {x: x2, y: H - y2}, thickness: g, color: azul, lineCap: LineCapStyle.Round});
    if (c.firma) { const e = encajar(trazos[c.firma], c); for (const [ini, ...resto] of curvas(e.l, e.x, e.y, e.k)) p.drawSvgPath(`M ${ini.join(' ')} ` + resto.map(([q, f]) => `Q ${q.join(' ')} ${f.join(' ')}`).join(' '), {x: 0, y: H, borderColor: azul, borderWidth: 1.1, borderLineCap: LineCapStyle.Round}); }
    else if (c.cruz) { const d = c.cruz / 2; raya(c.x - d, c.y - d, c.x + d, c.y + d, 1.4); raya(c.x + d, c.y - d, c.x - d, c.y + d, 1.4); }
    else { const t = escribible(c.texto), w = letra.widthOfTextAtSize(t, c.cuerpo); p.drawText(t, {x: c.x, y: H - c.y, size: c.max && w > c.max ? c.cuerpo * c.max / w : c.cuerpo, font: letra, color: azul}); } }
  const gorda = await doc.embedFont(StandardFonts.HelveticaBold), del = n => n ? gorda : letra, p = doc.addPage([A4.ancho, A4.alto]), alto = ANCHO_LOGO * LOGO.alto / LOGO.ancho; p.drawImage(await doc.embedJpg(LOGO.jpg), {x: 64, y: A4.alto - 64 - alto, width: ANCHO_LOGO, height: alto});
  for (const c of hojaClub((t, cuerpo, negrita) => del(negrita).widthOfTextAtSize(escribible(t), cuerpo))) { const t = escribible(c.texto), w = del(c.negrita).widthOfTextAtSize(t, c.cuerpo); p.drawText(t, {x: c.x, y: A4.alto - c.y, size: w > c.max ? c.cuerpo * c.max / w : c.cuerpo, font: del(c.negrita), color: rgb(.08, .13, .12)}); }
  doc.setTitle('Licencia 2027 · ' + valores.nombre); return doc.save();
}
window.hacerPdf = pdf; // para probarla

/* ---------- La página ---------- */
$('datos').append(...CAMPOS.map(campo)); $('datos-rep').append(...REPRESENTANTE.map(campo)); $('firmas').append(zona('suya', 'Tu firma'), zona('rep', 'Firma de quien representa al menor')); $('b-rep').hidden = true;
if (puesto.nombre && puesto.licencia) $('d-datos').textContent = 'Tu nombre y tu licencia ya vienen puestos. Mira que estén bien y rellena lo demás.';
$('compromisos-texto').append(...IMPRESO.COMPROMISOS.slice(0, 2).map(t => hacer('p', {textContent: t})));
$('anexo').append(...ANEXO.map(([tag, t]) => hacer(tag, {textContent: t})));
const casilla = c => { const e = hacer('input', {type: 'checkbox', id: c.id}); e.addEventListener('change', () => { valores[c.id] = e.checked; if (e.checked) $('e-' + c.id).textContent = ''; }); return hacer('div', {}, hacer('label', {className: 'casilla'}, e, hacer('span', {}, c.texto)), hacer('span', {className: 'error', id: 'e-' + c.id})); };
$('casillas').append(hacer('h3', {textContent: 'Necesarias para la licencia'}), ...CASILLAS.filter(c => c.hace_falta).map(casilla), hacer('h3', {textContent: 'Voluntarias'}), ...CASILLAS.filter(c => !c.hace_falta).map(casilla));
// Nada viene marcado, y los dos botones son iguales: el consentimiento de las voluntarias tiene que ser libre
const marcar = si => { for (const c of CASILLAS) if ($(c.id).checked !== si(c)) $(c.id).click(); }; $('todo').onclick = () => marcar(() => true); $('necesario').onclick = () => marcar(c => !!c.hace_falta);
for (const t of ['input', 'pointerdown']) $('f').addEventListener(t, e => { if (e.target.id !== 'ver') $('falta').textContent = ''; }); // el aviso se quita al seguir rellenando
$('f').addEventListener('submit', e => { e.preventDefault(); revisar(); }); // con la tecla Intro
$('ver').onclick = () => revisar(); // y no con un botón de enviar: dentro de un marco sin permiso para formularios, el navegador no avisa de que se ha pulsado
async function revisar() {
  $('falta').textContent = ''; const mal = [...CAMPOS, ...menor() ? REPRESENTANTE : []].filter(c => mirar(c)).map(c => c.id);
  for (const c of CASILLAS) if (c.hace_falta && !valores[c.id]) { $('e-' + c.id).textContent = 'Hay que marcarla'; mal.push(c.id); }
  for (const q of menor() ? ['suya', 'rep'] : ['suya']) if (largo(trazos[q]) < .15) { $('e-firma-' + q).textContent = 'Falta la firma'; mal.push('firma-' + q); }
  if (mal.length) { $('falta').textContent = mal.length === 1 ? 'Falta una cosa: está marcada en rojo.' : `Faltan ${mal.length} cosas: están marcadas en rojo.`; const e = $(mal[0]); e.scrollIntoView({block: 'center'}); e.focus({preventScroll: true}); return; }
  cuando = new Date(); $('ver').disabled = true; try { await enPantalla(); archivo = new File([await pdf()], `Licencia 2027 - ${valores.nombre.replace(/[\\/:*?"<>|]/g, ' ')}.pdf`, {type: 'application/pdf'}); $('aviso').textContent = ''; $('de-quien').textContent = valores.nombre; if (PRUEBA) $('explica').hidden = true; $('listo').hidden = false; $('f').hidden = true; $('listo').scrollIntoView(); $('t-listo').focus({preventScroll: true}); } catch (x) { $('falta').textContent = 'No he podido preparar el impreso. Vuelve a probar.'; console.error(x); } finally { $('ver').disabled = false; }
}
$('cambiar').onclick = () => { $('f').hidden = false; $('listo').hidden = true; $('f').scrollIntoView(); };
const pasar = d => $('hojas').scrollBy({left: d * $('hojas').clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); $('ant').onclick = () => pasar(-1); $('sig').onclick = () => pasar(1);
async function guardar() { // true si se ha guardado
  const ya = await PRUEBA?.guardar(archivo); if (typeof ya === 'boolean') return ya;
  const a = hacer('a', {href: URL.createObjectURL(archivo), download: archivo.name}); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); return true;
}
$('guardar').onclick = async () => {
  $('aviso').textContent = ''; try { $('aviso').textContent = await guardar() ? 'Guardado. Suele estar en Descargas.' : 'Aquí no se puede guardar. Abre esta página en el navegador del móvil.'; }
  catch (x) { $('aviso').textContent = x?.code === 'declined' ? 'No se ha guardado.' : 'Aquí no se puede guardar. Abre esta página en el navegador del móvil.'; }
};
$('copiar').onclick = async () => {
  const t = $('correo').textContent; try { await navigator.clipboard.writeText(t); $('aviso').textContent = 'Copiada. Pégala en «Para» cuando se abra el correo.'; } catch { getSelection().selectAllChildren($('correo')); $('aviso').textContent = 'No he podido copiarla. Mantén pulsada la dirección para copiarla tú.'; }
};
$('enviar').onclick = async () => {
  $('aviso').textContent = ''; if (PRUEBA) return PRUEBA.enviar(archivo);
  if (navigator.canShare?.({files: [archivo]})) { // solo el archivo, sin texto al lado. En Android el título es el asunto del correo; en el iPhone sale como otro mensaje, así que no va
    try { await navigator.share({files: [archivo], .../Android/.test(navigator.userAgent) && {title: `Licencia 2027 ${valores.nombre}`}}); $('aviso').textContent = 'Si ya lo has mandado, ya has acabado.'; return; } catch (x) { if (x.name === 'AbortError') { $('aviso').textContent = 'No se ha enviado. Pulsa «Enviar» otra vez cuando quieras.'; return; } }
  }
  await guardar(); $('aviso').textContent = 'Este aparato no deja enviar desde aquí, así que te he guardado el PDF. Suele estar en Descargas: adjúntalo tú en el correo.';
};
}
