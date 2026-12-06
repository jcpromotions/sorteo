/**
 * MESERAS · Villa Medusa
 * Proyecto de Apps Script APARTE (no toca el registro ni el sorteo).
 *
 * - Las meseras solo pueden AGREGAR ventas (mesa, consumo, $, personas).
 * - Los managers (con clave) pueden editar y borrar, y manejan
 *   las mesas apartadas, las bebidas y las claves.
 * - Los datos se guardan en pestañas nuevas de la hoja "Sordeo #1 11-24":
 *   "Ventas Meseras", "Mesas Apartadas" y "Bebidas".
 *   (Si no la encuentra, crea una hoja nueva "Meseras Villa Medusa".)
 *
 * La primera vez que un manager entra a la página, la clave que escriba
 * queda como clave de managers.
 */

var HOJA_ID = '1qImwgf87NVyXQyI9v1AZYZex4EX--fa9xPEO1vR3J3E';
var ZONA = 'America/Los_Angeles';

var H_VENTAS = 'Ventas Meseras';
var H_MESAS = 'Mesas Apartadas';
var H_BEBIDAS = 'Bebidas';
var C_VENTAS = ['ID', 'Noche', 'Hora', 'Mesera', 'Mesa', 'Consumo', 'Monto', 'Personas', 'Notas', 'Editado'];
var C_MESAS = ['ID', 'Noche', 'Mesa', 'ANombreDe', 'Promo', 'Personas', 'Pagado', 'Notas'];
var C_BEBIDAS = ['Bebida', 'Precio'];

/* ---------- Entrada ---------- */

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, data: 'Meseras activo' }))
    .setMimeType(ContentService.MimeType.JSON);
}

var API_ = {
  info: info,
  agregarVenta: agregarVenta,
  loginManager: loginManager,
  panelManager: panelManager,
  editarVenta: editarVenta,
  borrarVenta: borrarVenta,
  guardarMesa: guardarMesa,
  borrarMesa: borrarMesa,
  guardarBebidas: guardarBebidas,
  cambiarClaves: cambiarClaves
};

function doPost(e) {
  var salida;
  try {
    var p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var fn = API_[p.fn];
    if (!fn) throw new Error('Función no permitida.');
    salida = { ok: true, data: fn.apply(null, p.args || []) };
  } catch (err) {
    salida = { ok: false, error: (err && err.message) || String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(salida))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------- Ayudantes ---------- */

function libro_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('HOJA_ID') || HOJA_ID;
  try {
    return SpreadsheetApp.openById(id);
  } catch (e) {
    var ss = SpreadsheetApp.create('Meseras Villa Medusa');
    props.setProperty('HOJA_ID', ss.getId());
    return ss;
  }
}

function hoja_(nombre, cols, inicial) {
  var ss = libro_();
  var sh = ss.getSheetByName(nombre);
  if (!sh) {
    sh = ss.insertSheet(nombre);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:Z').setNumberFormat('@');
    if (inicial && inicial.length) sh.getRange(2, 1, inicial.length, cols.length).setValues(inicial);
  }
  return sh;
}

function filas_(sh, n) {
  var ult = sh.getLastRow();
  if (ult < 2) return [];
  return sh.getRange(2, 1, ult - 1, n).getDisplayValues();
}

// Una "noche" va de sábado 10 PM a domingo 7 AM: todo lo de antes de las 7 AM cuenta para el día anterior.
function nocheDe_(fecha) {
  return Utilities.formatDate(new Date(fecha.getTime() - 7 * 3600 * 1000), ZONA, 'yyyy-MM-dd');
}
function nocheHoy_() { return nocheDe_(new Date()); }
function horaAhora_() { return Utilities.formatDate(new Date(), ZONA, 'h:mm a'); }
function nuevoId_() { return Utilities.getUuid().slice(0, 8); }
function txt_(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 200); }
function num_(v) {
  var n = Number(String(v == null ? '' : v).replace(/[^0-9.]/g, ''));
  return isFinite(n) ? n : 0;
}

function claves_() {
  var p = PropertiesService.getScriptProperties();
  return { manager: p.getProperty('CLAVE_MANAGER') || '', mesera: p.getProperty('CLAVE_MESERA') || '' };
}
function checarMesera_(clave) {
  var c = claves_();
  if (c.mesera && txt_(clave) !== c.mesera && txt_(clave) !== c.manager) throw new Error('Clave de meseras incorrecta.');
}
function checarManager_(clave) {
  var c = claves_();
  if (!c.manager || txt_(clave) !== c.manager) throw new Error('Clave de manager incorrecta.');
}

function conLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ---------- Datos ---------- */

function bebidas_() {
  var sh = hoja_(H_BEBIDAS, C_BEBIDAS, [
    ['La Tentación (tequila o vodka)', '120'],
    ['Pecado Premium (Buchanan\'s, Black Label o Grey Goose)', '250']
  ]);
  return filas_(sh, 2).filter(function (r) { return r[0]; })
    .map(function (r) { return { nombre: r[0], precio: num_(r[1]) }; });
}

function mesas_(noche) {
  return filas_(hoja_(H_MESAS, C_MESAS), C_MESAS.length)
    .filter(function (r) { return r[0] && r[1] === noche; })
    .map(function (r) {
      return { id: r[0], noche: r[1], mesa: r[2], nombre: r[3], promo: r[4], personas: r[5], pagado: r[6], notas: r[7] };
    });
}

function ventas_(noche) {
  return filas_(hoja_(H_VENTAS, C_VENTAS), C_VENTAS.length)
    .filter(function (r) { return r[0] && (!noche || r[1] === noche); })
    .map(function (r) {
      return { id: r[0], noche: r[1], hora: r[2], mesera: r[3], mesa: r[4], consumo: r[5],
        monto: num_(r[6]), personas: r[7], notas: r[8], editado: r[9] };
    });
}

/* ---------- Meseras (solo ver y agregar) ---------- */

function info(clave) {
  var noche = nocheHoy_();
  var c = claves_();
  if (c.mesera && txt_(clave) !== c.mesera && txt_(clave) !== c.manager) {
    return { pideClave: true, noche: noche };
  }
  return { pideClave: false, noche: noche, mesas: mesas_(noche), bebidas: bebidas_(), ventas: ventas_(noche),
    hayManager: !!c.manager };
}

function agregarVenta(clave, v) {
  checarMesera_(clave);
  v = v || {};
  var mesera = txt_(v.mesera, 60), mesa = txt_(v.mesa, 30), consumo = txt_(v.consumo, 500);
  if (!mesera) throw new Error('Escribe tu nombre.');
  if (!mesa) throw new Error('Escribe el número de mesa.');
  if (!consumo) throw new Error('Escribe qué están consumiendo.');
  var monto = num_(v.monto);
  if (!(monto > 0)) throw new Error('Escribe cuánto es ($).');
  var personas = txt_(v.personas, 5);
  return conLock_(function () {
    var sh = hoja_(H_VENTAS, C_VENTAS);
    var id = nuevoId_();
    sh.appendRow([id, nocheHoy_(), horaAhora_(), mesera, mesa, consumo, String(monto), personas, txt_(v.notas, 300), '']);
    return { id: id };
  });
}

/* ---------- Managers ---------- */

function loginManager(clave) {
  clave = txt_(clave, 40);
  if (clave.length < 4) throw new Error('La clave debe tener al menos 4 números o letras.');
  return conLock_(function () {
    var p = PropertiesService.getScriptProperties();
    var actual = p.getProperty('CLAVE_MANAGER');
    if (!actual) { p.setProperty('CLAVE_MANAGER', clave); return { nueva: true }; }
    if (clave !== actual) throw new Error('Clave de manager incorrecta.');
    return { nueva: false };
  });
}

function panelManager(clave, noche) {
  checarManager_(clave);
  noche = txt_(noche, 10) || nocheHoy_();
  var todas = filas_(hoja_(H_VENTAS, C_VENTAS), 2).map(function (r) { return r[1]; });
  var noches = {};
  todas.forEach(function (n) { if (n) noches[n] = 1; });
  noches[nocheHoy_()] = 1;
  return {
    noche: noche, hoy: nocheHoy_(), noches: Object.keys(noches).sort().reverse(),
    ventas: ventas_(noche), mesas: mesas_(noche), bebidas: bebidas_(),
    claveMesera: claves_().mesera, hojaUrl: libro_().getUrl()
  };
}

function buscarFila_(sh, id) {
  var ult = sh.getLastRow();
  if (ult < 2) return 0;
  var ids = sh.getRange(2, 1, ult - 1, 1).getDisplayValues();
  for (var i = 0; i < ids.length; i++) if (ids[i][0] === id) return i + 2;
  return 0;
}

function editarVenta(clave, v) {
  checarManager_(clave);
  return conLock_(function () {
    var sh = hoja_(H_VENTAS, C_VENTAS);
    var fila = buscarFila_(sh, txt_(v.id));
    if (!fila) throw new Error('No se encontró esa venta.');
    sh.getRange(fila, 4, 1, 7).setValues([[txt_(v.mesera, 60), txt_(v.mesa, 30), txt_(v.consumo, 500),
      String(num_(v.monto)), txt_(v.personas, 5), txt_(v.notas, 300), 'Editado ' + horaAhora_()]]);
    return true;
  });
}

function borrarVenta(clave, id) {
  checarManager_(clave);
  return conLock_(function () {
    var sh = hoja_(H_VENTAS, C_VENTAS);
    var fila = buscarFila_(sh, txt_(id));
    if (!fila) throw new Error('No se encontró esa venta.');
    sh.deleteRow(fila);
    return true;
  });
}

function guardarMesa(clave, m) {
  checarManager_(clave);
  m = m || {};
  if (!txt_(m.mesa)) throw new Error('Escribe el número de mesa.');
  return conLock_(function () {
    var sh = hoja_(H_MESAS, C_MESAS);
    var datos = [txt_(m.mesa, 30), txt_(m.nombre, 80), txt_(m.promo, 120), txt_(m.personas, 5),
      txt_(m.pagado, 40), txt_(m.notas, 300)];
    var fila = m.id ? buscarFila_(sh, txt_(m.id)) : 0;
    if (fila) { sh.getRange(fila, 3, 1, 6).setValues([datos]); return true; }
    sh.appendRow([nuevoId_(), txt_(m.noche, 10) || nocheHoy_()].concat(datos));
    return true;
  });
}

function borrarMesa(clave, id) {
  checarManager_(clave);
  return conLock_(function () {
    var sh = hoja_(H_MESAS, C_MESAS);
    var fila = buscarFila_(sh, txt_(id));
    if (fila) sh.deleteRow(fila);
    return true;
  });
}

function guardarBebidas(clave, lista) {
  checarManager_(clave);
  lista = (lista || []).filter(function (b) { return b && txt_(b.nombre); }).slice(0, 200)
    .map(function (b) { return [txt_(b.nombre, 120), String(num_(b.precio))]; });
  return conLock_(function () {
    var sh = hoja_(H_BEBIDAS, C_BEBIDAS);
    var ult = sh.getLastRow();
    if (ult > 1) sh.getRange(2, 1, ult - 1, 2).clearContent();
    if (lista.length) sh.getRange(2, 1, lista.length, 2).setValues(lista);
    return true;
  });
}

function cambiarClaves(clave, nuevaManager, nuevaMesera) {
  checarManager_(clave);
  var p = PropertiesService.getScriptProperties();
  nuevaManager = txt_(nuevaManager, 40);
  if (nuevaManager) {
    if (nuevaManager.length < 4) throw new Error('La clave de managers debe tener al menos 4 números o letras.');
    p.setProperty('CLAVE_MANAGER', nuevaManager);
  }
  if (nuevaMesera != null) {
    nuevaMesera = txt_(nuevaMesera, 40);
    if (nuevaMesera) p.setProperty('CLAVE_MESERA', nuevaMesera); else p.deleteProperty('CLAVE_MESERA');
  }
  return true;
}
