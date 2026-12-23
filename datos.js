// Guarda las OP y cajas en el teléfono y las manda a la hoja de Google cuando hay señal.
(function (global) {
  const L = typeof require === 'function' ? require('./logica.js') : global.Logica;
  const LLAVE = 'muestreo-corte';
  const k = num => String(num == null ? '' : num).trim().toUpperCase();

  function crearDatos({ almacen, pedir, url, ahora = Date.now }) {
    let e = { usuario: null, ops: {}, cajas: {}, mis: [], pend: { ops: {}, cajas: {} } };
    try { e = Object.assign(e, JSON.parse(almacen.getItem(LLAVE))); } catch (err) { /* primera vez */ }
    const grabar = () => almacen.setItem(LLAVE, JSON.stringify(e));
    const copia = x => (x ? JSON.parse(JSON.stringify(x)) : null);
    const nuevoId = () => global.crypto && global.crypto.randomUUID ? global.crypto.randomUUID()
      : Date.now().toString(36) + Math.random().toString(36).slice(2);

    const cajasDe = num => Object.values(e.cajas).filter(c => k(c.op) === k(num))
      .sort((a, b) => a.numero - b.numero || a.revision - b.revision);

    function resumir(op, caja) {
      const r = L.resultadoCaja(op, caja);
      caja.resumen = { piezas: r.piezas, aMedir: r.aMedir, pctLargo: r.largo.pct, pctAncho: r.ancho && r.ancho.pct };
      return r;
    }
    function incluir(num) { if (!e.mis.includes(k(num))) e.mis.push(k(num)); }

    async function pedirJson(direccion, opciones) {
      const senal = global.AbortSignal && AbortSignal.timeout ? { signal: AbortSignal.timeout(30000) } : {};
      const r = await pedir(direccion, Object.assign(senal, opciones));
      const j = await r.json();
      // "hoja" distingue un error de la hoja de la falta de señal.
      if (!j.ok) throw Object.assign(new Error(j.error), { hoja: j.error || 'Error de la hoja' });
      return j;
    }
    let errorHoja = '';

    // Siempre posterior a la versión anterior, aunque el reloj de otro teléfono vaya adelantado.
    const sello = previo => Math.max(ahora(), ((previo && previo.actualizado) || 0) + 1);

    // Recalcula las cajas con las medidas de la OP; una liberada que ya no cumple se retiene.
    function recalcular(op, antes) {
      const cambios = [];
      cajasDe(op.op).forEach(c => {
        const previo = JSON.stringify(c.resumen), estado = c.estado;
        const nuevo = resumir(op, c).puedeLiberar;
        const viejo = antes ? L.resultadoCaja(antes, c).puedeLiberar : estado === 'liberada' || nuevo;
        if (viejo !== nuevo) cambios.push({ numero: c.numero, revision: c.revision, cumple: nuevo });
        if (!nuevo && estado === 'liberada') c.estado = 'retenida';
        if (c.estado !== estado || previo !== JSON.stringify(c.resumen)) { c.actualizado = sello(c); e.pend.cajas[c.id] = true; }
      });
      return cambios;
    }

    // Devuelve las cajas cuyo resultado cambió al corregir las medidas de la OP.
    function guardarOp(op) {
      const antes = e.ops[k(op.op)];
      const nueva = Object.assign(copia(op), { actualizado: sello(antes) });
      const cambios = antes ? recalcular(nueva, antes) : [];
      e.ops[k(op.op)] = nueva;
      e.pend.ops[k(op.op)] = true;
      incluir(op.op);
      grabar();
      return cambios;
    }

    function guardarCaja(caja) {
      const u = e.usuario || {};
      Object.assign(caja, { actualizado: Math.max(sello(e.cajas[caja.id]), sello(caja)), inspectora: u.nombre || '', turno: u.turno || '' });
      resumir(e.ops[k(caja.op)], caja);
      // La primera vez que se guarda; las cajas de la versión anterior toman su último cambio.
      const antes = e.cajas[caja.id];
      caja.creada = caja.creada || (antes && antes.actualizado) || ahora();
      e.cajas[caja.id] = copia(caja);
      e.pend.cajas[caja.id] = true;
      grabar();
    }

    async function enviarUna() {
      const tipos = { ops: e.ops, cajas: e.cajas };
      const lote = {}, sellos = {};
      for (const t in tipos) {
        lote[t] = Object.keys(e.pend[t]).map(id => copia(tipos[t][id]));
        sellos[t] = Object.keys(e.pend[t]).map(id => [id, tipos[t][id].actualizado]);
      }
      if (!lote.ops.length && !lote.cajas.length) { limpiar(); return true; }
      try {
        await pedirJson(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(lote) });
        errorHoja = '';
      } catch (err) { errorHoja = err.hoja || ''; return false; }
      // Sólo se da por enviado lo que no volvió a cambiar mientras viajaba.
      for (const t in sellos) sellos[t].forEach(([id, sello]) => { if (tipos[t][id].actualizado === sello) delete e.pend[t][id]; });
      limpiar();
      return !Object.keys(e.pend.ops).length && !Object.keys(e.pend.cajas).length;
    }
    let cola = Promise.resolve();
    const enviar = () => (cola = cola.then(enviarUna, enviarUna));

    const porEnviar = num => !!e.pend.ops[k(num)] || cajasDe(num).some(c => e.pend.cajas[c.id]);

    // Quita la OP de la lista y sus cajas del teléfono (ya están en la hoja).
    function soltar(num) {
      e.mis = e.mis.filter(x => x !== k(num));
      cajasDe(num).forEach(c => delete e.cajas[c.id]);
    }
    function limpiar() {
      e.mis.filter(n => e.ops[n].estado === 'terminada' && !porEnviar(n)).forEach(soltar);
      grabar();
    }

    async function cerrarTurno(num) {
      await enviar();
      if (porEnviar(num)) return false;
      soltar(num);
      grabar();
      return true;
    }

    function cambiarEstado(num, estado) { guardarOp(Object.assign(copia(e.ops[k(num)]), { estado })); }

    // Trae la OP y sus cajas de la hoja.
    async function traer(num) {
      const j = await pedirJson(url + '?op=' + encodeURIComponent(k(num)));
      // Lo del teléfono que todavía no se envía, o es más nuevo, manda.
      const tomar = (mapa, pend, id, x) => {
        if (!pend[id] && (!mapa[id] || mapa[id].actualizado <= x.actualizado)) mapa[id] = x;
      };
      if (j.op) tomar(e.ops, e.pend.ops, k(num), j.op);
      if (!e.ops[k(num)]) return;
      j.cajas.forEach(c => tomar(e.cajas, e.pend.cajas, c.id, c));
      const cambios = recalcular(e.ops[k(num)]);
      grabar();
      return cambios;
    }

    async function abrirOp(num) {
      try { await traer(num); } catch (err) {
        if (err.hoja) return 'error';
        // Sin señal sólo se sigue una OP que todavía está en mi lista.
        return e.mis.includes(k(num)) ? 'cargada' : 'sin señal';
      }
      if (!e.ops[k(num)]) return 'nueva';
      if (e.ops[k(num)].estado !== 'terminada') { incluir(num); grabar(); }
      return 'cargada';
    }

    // Actualiza una OP abierta en pantalla con lo de otros teléfonos. Dice si algo cambió.
    async function refrescar(num) {
      const foto = () => JSON.stringify([e.ops[k(num)], cajasDe(num)]);
      const antes = foto(), estaba = e.mis.includes(k(num));
      try {
        // Si mientras tanto se cerró el turno, no se vuelve a bajar nada.
        if (!estaba) return false;
        await traer(num);
      } catch (err) { return false; }
      return antes !== foto();
    }

    // Corregir, terminar y reabrir parten de lo último que hay en la hoja, así no regresan
    // lo que otra inspectora ya cambió. Por eso piden señal.
    async function alDia(num) {
      try { await traer(num); return true; } catch (err) { return false; }
    }
    async function corregirOp(num, campos) {
      if (!await alDia(num)) return { estado: 'sin señal', cambios: [] };
      return { estado: 'ok', cambios: guardarOp(Object.assign(copia(e.ops[k(num)]), campos)) };
    }
    async function terminarOp(num) {
      if (!await alDia(num)) return 'sin señal';
      cambiarEstado(num, 'terminada');
      return await cerrarTurno(num) ? 'ok' : 'pendiente';
    }
    async function reabrirOp(num) {
      if (!await alDia(num)) return 'sin señal';
      cambiarEstado(num, 'abierta');
      return 'ok';
    }

    async function medidasDeItem(item) {
      try {
        const j = await pedirJson(url + '?item=' + encodeURIComponent(k(item)));
        if (j.medidas) return j.medidas;
      } catch (err) { /* sin señal: se busca en el teléfono */ }
      const o = Object.values(e.ops).filter(x => k(x.item) === k(item)).sort((a, b) => b.actualizado - a.actualizado)[0];
      return o ? { producto: o.producto, largo: o.largo, ancho: o.ancho, etiqueta: o.etiqueta } : null;
    }

    function nuevaCaja(num) {
      const lista = cajasDe(num);
      const ultima = lista.slice().sort((a, b) => b.actualizado - a.actualizado)[0] || {};
      return {
        id: nuevoId(), op: e.ops[k(num)].op, numero: lista.reduce((m, c) => Math.max(m, c.numero), 0) + 1, revision: 1,
        maquina: ultima.maquina || '', operador: ultima.operador || '', factor: ultima.factor || null, peso: null,
        largo: {}, ancho: {}, defectos: {}, observaciones: '', estado: 'en proceso'
      };
    }

    function nuevaRevision(id) {
      const c = e.cajas[id];
      const revision = 1 + cajasDe(c.op).filter(x => x.numero === c.numero).reduce((m, x) => Math.max(m, x.revision), 0);
      return Object.assign(copia(c), { id: nuevoId(), revision, creada: undefined, largo: {}, ancho: {}, defectos: {}, toques: [], observaciones: '', estado: 'en proceso' });
    }

    return {
      usuario: () => copia(e.usuario),
      ponerUsuario: u => { e.usuario = u; grabar(); },
      misOps: () => e.mis.map(n => copia(e.ops[n])),
      op: num => copia(e.ops[k(num)]),
      cajas: num => copia(cajasDe(num)),
      numeroRepetido: (num, numero, id) => {
        const revision = e.cajas[id] ? e.cajas[id].revision : 1;
        return cajasDe(num).some(c => c.id !== id && c.numero === numero && c.revision === revision);
      },
      pendientes: () => Object.keys(e.pend.ops).length + Object.keys(e.pend.cajas).length,
      abrirOp, medidasDeItem, guardarOp, guardarCaja, nuevaCaja, nuevaRevision, enviar, cerrarTurno,
      refrescar, corregirOp, terminarOp, reabrirOp,
      errorHoja: () => errorHoja
    };
  }

  const Datos = { crearDatos };
  if (typeof module === 'object' && module.exports) module.exports = Datos;
  else global.Datos = Datos;
})(this);
