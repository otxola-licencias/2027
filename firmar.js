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
// La hoja del club, al final y aparte del impreso, con la misma firma y el aspecto de los informes del club. El texto es el que enseña la página antes de firmar, en los dos idiomas. mide(texto, cuerpo, negrita) da el ancho
// Devuelve [{texto, x, y, cuerpo, negrita, color}, {raya: [x1, y1, x2, y2], grosor, color}, {fondo: [x, y, ancho, alto], color} y {x, y, ancho, alto, firma: 'suya' o 'rep'}]
const A4 = {ancho: 595.32, alto: 841.92}, EN_HOJA = {ancho: 116, alto: 116 * LOGO.alto / LOGO.ancho, x: A4.ancho - 40 - 116, y: 44}, logo = document.querySelector('header img'), TINTA = '#14211f', GRIS = '#52615c', VERDE = '#12332e', CLARO = '#eef2f0', LINEA = '#9aaaa4';
// La dirección física del club, para el pie de su hoja, al estilo del impreso de la Federación
const DIRECCION = 'Calle Juan María Guelbenzu, 36, bajo (31005 Pamplona / Iruñea)';
// La fecha escrita en euskera: 2026ko abenduaren 29a (regla 37 de Euskaltzaindia). 11 y 31 (hamaika) ya acaban en a. «ko» vale para 2026 y 2027: revisarlo cada temporada, como las medidas
const HILAK = ['urtarrila', 'otsaila', 'martxoa', 'apirila', 'maiatza', 'ekaina', 'uztaila', 'abuztua', 'iraila', 'urria', 'azaroa', 'abendua'];
const HERRIAK = {pamplona: 'Iruñea', iruna: 'Iruñea', 'pamplona/iruna': 'Iruñea', baranain: 'Barañain', burlada: 'Burlata', villava: 'Atarrabia', huarte: 'Uharte', ansoain: 'Antsoain', 'zizur mayor': 'Zizur Nagusia', noain: 'Noain', estella: 'Lizarra', tudela: 'Tutera'}; // los demás, como los escriba cada cual
function fechaEu(dia) { const d = dia.getDate(); return `${dia.getFullYear()}ko ${HILAK[dia.getMonth()]}ren ${d}${d === 11 || d === 31 ? '' : 'a'}`; }
function lugarDos(pueblo) { const es = pueblo.trim(), eu = HERRIAK[es.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')] ?? es; return eu === es ? es : `${eu} / ${es}`; }
// Para justificar sin huecos: las palabras largas se pueden partir por sílabas (dos letras o más antes del guion y tres o más después; nunca un correo ni un número). Devuelve [{t, pega: va pegado al anterior, guion: si se parte aquí lleva guion}]
const silabas = s => s.length < 7 || /[\d@()]/.test(s) ? [s] : s.replace(/([aeiouáéíóúü])([b-df-hj-np-tv-zñ]*?)(tx|ts|tz|dd|tt|rr|ll|ch|[pbkgfct][rl]|dr|qu|gu(?=[eéií])|[b-df-hj-np-tv-zñ])(?=[aeiouáéíóúü])/giu, '$1$2|$3').split('|');
function trozos(texto) {
  const l = []; for (const palabra of texto.split(' ')) palabra.match(/[^-]+-?|-/g).forEach((parte, n) => { const s = silabas(parte), ok = []; let va = ''; s.forEach((x, k) => { va += x; const resto = s.slice(k + 1).join('').replace(/[^\p{L}]/gu, ''); if (!resto || (va.length > 1 && resto.length > 2)) { ok.push(va); va = ''; } }); if (va) ok[ok.length - 1] += va; ok.forEach((x, k) => l.push({t: x, pega: n + k > 0, guion: k > 0})); }); return l;
}
// Las líneas de un párrafo, justificadas: de todas las maneras de partirlo, la de huecos más parejos. Devuelve [{palabras, hueco}]; la última, sin hueco: no se justifica
function justificar(texto, ancho, medir) {
  const p = trozos(texto), n = p.length, w = p.map(x => medir(x.t)), esp = medir(' '), guion = medir('-'), coste = [0, ...Array(n).fill(Infinity)], de = [];
  for (let j = 1; j <= n; j++) { const corta = j < n && p[j].guion, raya = corta || p[j - 1].t.endsWith('-'); for (let i = j - 1, a = corta ? guion : 0, h = 0; i >= 0; i--) { a += w[i]; if (i < j - 1 && !p[i + 1].pega) h++; if (a + h * esp > ancho && i < j - 1) break; const hueco = h ? (ancho - a) / h : 60, sola = i > 0 && p[i].pega, x = coste[i] + (j === n ? (a + h * esp < ancho / 5 ? 40 : 0) + (sola && !h ? 400 : 0) : (hueco - esp) ** 2 * Math.max(h, 1) + (corta ? 40 : 0) + (raya && sola ? 150 : 0)); if (x < coste[j]) { coste[j] = x; de[j] = {i, hueco: j < n && hueco, corta}; } } }
  const l = []; for (let j = n; j; j = de[j].i) { const palabras = []; for (const x of p.slice(de[j].i, j)) if (x.pega && palabras.length) palabras[palabras.length - 1] += x.t; else palabras.push(x.t); if (de[j].corta) palabras[palabras.length - 1] += '-'; l.unshift({palabras, hueco: de[j].hueco}); } return l;
}
function hojaClub(mide) {
  const l = [], x = 40, der = A4.ancho - x, col = (der - x - 28) / 2, x2 = der - col; let y;
  const pon = (texto, x, y, cuerpo, {negrita = false, color = TINTA, cabe = der - x} = {}) => { const w = mide(texto, cuerpo, negrita), k = Math.min(1, cabe / w); l.push({texto, x, y, cuerpo: cuerpo * k, negrita, color}); return w * k; }, raya = (x1, y1, x2, y2, grosor = .6, color = LINEA) => l.push({raya: [x1, y1, x2, y2], grosor, color}), marco = (x, y, w, h) => { raya(x, y, x + w, y); raya(x, y + h, x + w, y + h); raya(x, y, x, y + h); raya(x + w, y, x + w, y + h); };
  const correo = $('correo').textContent, dos = (eu, es, x, y, cabe) => { pon(eu, x, y, 9.5, {negrita: true, cabe}); pon(es, x, y + 11.5, 9, {color: GRIS, cabe}); };
  // La cabecera, como la de los informes: el club y el título a la izquierda y el logo a la derecha. El título dice lo que es, el aviso de datos: con «Licencia temporada 2027» parecía una licencia del club (Joanes, 29/12/2026). El NIF, la dirección y el correo van al pie, como en el impreso de la Federación
  const cabe = EN_HOJA.x - x - 20; pon('GE OTXOLA ET', x, 59, 10, {negrita: true, color: VERDE}); const titulo = i => $('club').querySelector(`:scope > [lang=${i}] h3`).textContent.trim(); pon(titulo('eu'), x, 76, 14, {negrita: true, cabe}); pon(titulo('es'), x, 91.5, 12, {color: GRIS, cabe}); raya(x, 108, der, 108, 2, VERDE);
  // El texto, en dos columnas justificadas: euskera a la izquierda y castellano a la derecha, como en los papeles del club. Lo que sobre de página se reparte en aire, para que no quede un hueco abajo
  const C = 10.5, PIE = 100, textos = ['eu', 'es'].map(i => [...$('club').querySelectorAll(`:scope > [lang=${i}] p`)].map(e => justificar(e.textContent.replace(/\s+/g, ' ').trim(), col, s => mide(s, C, false))));
  const FILA = 21, FIRMA = menor() ? 106 : 80, firmas = 3 * FILA, alto = inter => Math.max(...textos.map(t => t.reduce((s, filas) => s + filas.length * C * inter + C, 0))) - C; let inter = 1.75; const base = () => 130 + 38 + 32 + alto(inter) + 26 + firmas + FIRMA; while (inter > 1.4 && base() > A4.alto - PIE) inter -= .05; const aire = Math.max(0, A4.alto - PIE - base()), parrafo = C + aire * .06, ALTO_F = FIRMA + aire * .12;
  // De quién es la hoja. Ni el DNI ni el tipo de licencia hacen falta aquí: ya van en el impreso
  const a = 122, fila = (eu, es, valor, y, f, cuerpo) => { l.push({fondo: [x, y, a, f], color: CLARO}); marco(x, y, der - x, f); raya(x + a, y, x + a, y + f); dos(eu, es, x + 10, y + f / 2 - 2.5, a - 18); if (valor) pon(valor, x + a + 12, y + f / 2 + cuerpo * .36, cuerpo, {color: AZUL, cabe: der - x - a - 24}); };
  y = 130; fila('Izen-abizenak', 'Nombre y apellidos', valores.nombre, y, 38, 12.5); y += 38 + 32 + aire * .22;
  const arriba = y; textos.forEach((t, n) => { let v = arriba; const x0 = n ? x2 : x; for (const filas of t) { for (const {palabras, hueco} of filas) { if (!hueco) pon(palabras.join(' '), x0, v, C, {cabe: col}); else { let u = x0; for (const w of palabras) u += pon(w, u, v, C, {cabe: col}) + hueco; } v += C * inter; } v += parrafo; } });
  y = arriba + alto(inter) + (Math.max(...textos.map(t => t.length)) - 1) * (parrafo - C); raya(x + col + 14, arriba - 9, x + col + 14, y - C); y += 26 + aire * .42;
  // Quién firma, el lugar y la fecha, uno debajo de otro, centrados y sin recuadros, y debajo la firma. Con menos de 18 años, dos firmas, cada una con su nombre
  const [d, m, an] = [cuando.getDate(), cuando.getMonth(), cuando.getFullYear()], centro = A4.ancho / 2;
  const enMedio = (medio, y, cabe, ...trozos) => { const w = trozos.reduce((s, [t, c, o]) => s + mide(t, c, o?.negrita ?? false), 0), k = Math.min(1, cabe / w); let u = medio - w * k / 2; for (const [t, c, o] of trozos) u += pon(t, u, y, c * k, {...o, cabe: A4.ancho}); }, rotulo = (eu, es) => [[eu, 11, {negrita: true}], [` / ${es}:`, 11, {color: GRIS}]];
  for (const [eu, es, valor] of [['Izen-abizenak', 'Nombre y apellidos', valores.nombre], ['Lekua', 'Lugar', lugarDos(valores.poblacion)], ['Data', 'Fecha', `${fechaEu(cuando)} / ${d} de ${MESES[m]} de ${an}`]]) { enMedio(centro, y + 8, der - x, ...rotulo(eu, es), [' ', 11], [' ' + valor, 11.5, {color: AZUL}]); y += FILA; }
  if (menor()) [['Eskatzailearen sinadura', 'Firma de la persona solicitante', valores.nombre, x, 'suya'], ['Legezko ordezkariaren sinadura', 'Firma del representante legal', valores.rep_nombre, x2, 'rep']].forEach(([eu, es, quien, x, firma]) => { const medio = x + col / 2; enMedio(medio, y + 12, col, [eu, 9.5, {negrita: true}]); enMedio(medio, y + 23.5, col, [es, 9, {color: GRIS}]); l.push({x: x + col * .15, y: y + 30, ancho: col * .7, alto: Math.min(60, ALTO_F - 48), firma}); enMedio(medio, y + ALTO_F - 3, col, [quien, 9.5, {color: AZUL}]); });
  else { enMedio(centro, y + 8, col, ...rotulo('Sinadura', 'Firma')); l.push({x: centro - col * .35, y: y + 18, ancho: col * .7, alto: Math.min(66, ALTO_F - 20), firma: 'suya'}); }
  // El pie, también centrado: quién es el club, dónde está, su NIF y su correo
  raya(x, 760, der, 760); [[['Otxola Espeleologia Taldea / Grupo de Espeleología Otxola', 8.5, {negrita: true}]], [[DIRECCION, 8.5]], [['IFZ / NIF: ', 8.5, {negrita: true}], ['G31355605', 8.5]], [['Emaila / E-mail: ', 8.5, {negrita: true}], [correo, 8.5]]].forEach((trozos, i) => enMedio(centro, 774 + i * 11.5, der - x, ...trozos));
  return l;
}
async function enPantalla() {
  $('hojas').replaceChildren(...await Promise.all(HOJAS.map(async (h, i) => {
    const im = FOTOS[i]; await im.decode().catch(() => { im.src = h.foto; return im.decode(); }); /* si no llegó, otra vez */ const l = hacer('canvas', {width: im.naturalWidth, height: im.naturalHeight}), x = l.getContext('2d'), k = im.naturalWidth / h.ancho; x.drawImage(im, 0, 0); x.scale(k, k); x.fillStyle = AZUL;
    for (const c of cosas()) if (c.hoja === i) { if (c.firma) { const e = encajar(trazos[c.firma], c); trazar(x, e.l, e.x, e.y, e.k, 1.1); } else if (c.cruz) { x.strokeStyle = AZUL; x.lineWidth = 1.4; const d = c.cruz / 2; x.beginPath(); x.moveTo(c.x - d, c.y - d); x.lineTo(c.x + d, c.y + d); x.moveTo(c.x + d, c.y - d); x.lineTo(c.x - d, c.y + d); x.stroke(); } else { x.font = `${c.cuerpo}px ${LETRA}`; const w = x.measureText(c.texto).width; if (c.max && w > c.max) x.font = `${c.cuerpo * c.max / w}px ${LETRA}`; x.fillText(c.texto, c.x, c.y); } }
    l.setAttribute('role', 'img'); l.setAttribute('aria-label', `Hoja ${i + 1} del impreso, rellena`); return hacer('figure', {}, l, hacer('figcaption', {textContent: `Hoja ${i + 1} de ${HOJAS.length}`}));
  })));
  const k = FOTOS[0].naturalWidth / A4.ancho, l = hacer('canvas', {width: FOTOS[0].naturalWidth, height: Math.round(A4.alto * k)}), x = l.getContext('2d'), tipo = (cuerpo, negrita) => { x.font = `${negrita ? 'bold ' : ''}${cuerpo}px ${LETRA}`; };
  x.fillStyle = '#fff'; x.fillRect(0, 0, l.width, l.height); x.scale(k, k); if (logo.naturalWidth) x.drawImage(logo, EN_HOJA.x, EN_HOJA.y, EN_HOJA.ancho, EN_HOJA.alto);
  for (const c of hojaClub((t, cuerpo, negrita) => { tipo(cuerpo, negrita); return x.measureText(t).width; })) {
    if (c.firma) { const e = encajar(trazos[c.firma], c); trazar(x, e.l, e.x, e.y, e.k, 1.1); } else if (c.fondo) { x.fillStyle = c.color; x.fillRect(...c.fondo); } else if (c.raya) { x.strokeStyle = c.color; x.lineWidth = c.grosor; x.lineCap = 'butt'; x.beginPath(); x.moveTo(c.raya[0], c.raya[1]); x.lineTo(c.raya[2], c.raya[3]); x.stroke(); } else { tipo(c.cuerpo, c.negrita); x.fillStyle = c.color; x.fillText(c.texto, c.x, c.y); }
  }
  l.setAttribute('role', 'img'); l.setAttribute('aria-label', 'Hoja del club: para qué usa GE Otxola los datos, con tu nombre, la fecha y la misma firma'); $('hojas').append(hacer('figure', {}, l, hacer('figcaption', {textContent: 'Hoja del club, aparte del impreso'})));
}
async function pdf() {
  const {PDFDocument, StandardFonts, rgb, LineCapStyle} = PDFLib, doc = await IMPRESO.abrir(PDFDocument), letra = await doc.embedFont(StandardFonts.Helvetica), azul = rgb(16 / 255, 36 / 255, 107 / 255), hojas = doc.getPages(), escribible = t => [...t].filter(x => { try { letra.encodeText(x); return true; } catch { return false; } }).join('');
  const firmarEn = (p, c) => { const e = encajar(trazos[c.firma], c); for (const [ini, ...resto] of curvas(e.l, e.x, e.y, e.k)) p.drawSvgPath(`M ${ini.join(' ')} ` + resto.map(([q, f]) => `Q ${q.join(' ')} ${f.join(' ')}`).join(' '), {x: 0, y: p.getHeight(), borderColor: azul, borderWidth: 1.1, borderLineCap: LineCapStyle.Round}); };
  for (const c of cosas()) { const p = hojas[c.hoja], H = p.getHeight(), raya = (x1, y1, x2, y2, g) => p.drawLine({start: {x: x1, y: H - y1}, end: {x: x2, y: H - y2}, thickness: g, color: azul, lineCap: LineCapStyle.Round});
    if (c.firma) firmarEn(p, c);
    else if (c.cruz) { const d = c.cruz / 2; raya(c.x - d, c.y - d, c.x + d, c.y + d, 1.4); raya(c.x + d, c.y - d, c.x - d, c.y + d, 1.4); }
    else { const t = escribible(c.texto), w = letra.widthOfTextAtSize(t, c.cuerpo); p.drawText(t, {x: c.x, y: H - c.y, size: c.max && w > c.max ? c.cuerpo * c.max / w : c.cuerpo, font: letra, color: azul}); } }
  const gorda = await doc.embedFont(StandardFonts.HelveticaBold), del = n => n ? gorda : letra, p = doc.addPage([A4.ancho, A4.alto]); p.drawImage(await doc.embedJpg(LOGO.jpg), {x: EN_HOJA.x, y: A4.alto - EN_HOJA.y - EN_HOJA.alto, width: EN_HOJA.ancho, height: EN_HOJA.alto});
  const tono = h => rgb(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
  const mide = (t, cuerpo, negrita) => [...escribible(t)].reduce((s, x) => s + del(negrita).widthOfTextAtSize(x, cuerpo), 0); // letra a letra: lo que ocupa de verdad, porque drawText no junta las parejas de letras y widthOfTextAtSize del texto entero sí
  for (const c of hojaClub(mide)) {
    if (c.firma) firmarEn(p, c); else if (c.fondo) { const [x, y, width, height] = c.fondo; p.drawRectangle({x, y: A4.alto - y - height, width, height, color: tono(c.color)}); } else if (c.raya) p.drawLine({start: {x: c.raya[0], y: A4.alto - c.raya[1]}, end: {x: c.raya[2], y: A4.alto - c.raya[3]}, thickness: c.grosor, color: tono(c.color)}); else p.drawText(escribible(c.texto), {x: c.x, y: A4.alto - c.y, size: c.cuerpo, font: del(c.negrita), color: tono(c.color)});
  }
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
