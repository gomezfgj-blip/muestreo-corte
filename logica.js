// Reglas de cálculo del muestreo de Corte. Las medidas se comparan en milésimas de pulgada
// (4.7" = 4700) para que los decimales no engañen.
(function (global) {
  const PASO = 500; // media pulgada

  const DEFECTOS = [
    { clave: 'venas', texto: 'Venas grandes' },
    { clave: 'rasgaduras', texto: 'Rasgaduras o agujeros' },
    { clave: 'suciedad', texto: 'Suciedad o manchas' },
    { clave: 'contaminacion', texto: 'Contaminación' },
    { clave: 'deformes', texto: 'Deforme o huecos' },
    { clave: 'humedad', texto: 'Humedad' },
    { clave: 'rebabas', texto: 'Rebabas o hilos' },
    { clave: 'incompleto', texto: 'Corte incompleto o doble' },
    { clave: 'chueco', texto: 'Corte chueco' }
  ];

  function leerNumero(texto) {
    const t = String(texto == null ? '' : texto).trim().replace(',', '.');
    return /^(\d+(\.\d*)?|\.\d+)$/.test(t) ? Number(t) : null;
  }

  const mil = x => Math.round(x * 1000);
  const positivo = x => typeof x === 'number' && isFinite(x) && x > 0;
  const pulgadas = m => (m % 100 === 0 ? (m / 1000).toFixed(1) : String(m / 1000)) + '"';

  function rangoLargo(spec) {
    return { piso: mil(spec) - PASO, tope: mil(spec) + 2 * PASO };
  }

  // El ancho admite ±1", pero nunca pasa de la etiqueta menos ½".
  function rangoAncho(spec, etiqueta) {
    return { piso: mil(spec) - 2 * PASO, tope: Math.min(mil(spec) + 2 * PASO, mil(etiqueta) - PASO) };
  }

  function casillasLargo(spec) {
    const r = rangoLargo(spec);
    const casillas = [];
    for (let i = -4; i <= 5; i++) {
      const v = mil(spec) + i * PASO;
      // Los extremos son abiertos: se guardan aparte para que nunca cuenten como buenos.
      const [prefijo, extremo] = i === -4 ? ['menos:', ' o menos'] : i === 5 ? ['mas:', ' o más'] : ['', ''];
      casillas.push({ clave: prefijo + v, texto: pulgadas(v) + extremo, enTolerancia: v >= r.piso && v <= r.tope });
    }
    return casillas;
  }

  function casillasAncho(spec, etiqueta) {
    const r = rangoAncho(spec, etiqueta);
    const valores = [];
    for (let v = r.piso; v < r.tope; v += PASO) valores.push(v);
    valores.push(r.tope);
    return [
      { clave: 'menos:' + r.piso, texto: 'menos de ' + pulgadas(r.piso), enTolerancia: false },
      ...valores.map(v => ({ clave: String(v), texto: pulgadas(v) + (v === r.tope ? ' (tope)' : ''), enTolerancia: true })),
      { clave: 'mas:' + r.tope, texto: 'más de ' + pulgadas(r.tope), enTolerancia: false }
    ];
  }

  // Si se corrige la spec, lo ya contado en medidas que no tienen casilla se muestra al final.
  function casillasConSobrantes(casillas, cuentas, rango) {
    const conocidas = new Set(casillas.map(c => c.clave));
    const sobrantes = Object.keys(cuentas || {}).filter(k => !conocidas.has(k)).map(clave => {
      const [a, b] = clave.split(':');
      const v = Number(b === undefined ? a : b);
      const texto = b === undefined ? pulgadas(v) : (a === 'menos' ? 'menos de ' : 'más de ') + pulgadas(v);
      return { clave, texto, enTolerancia: b === undefined && v >= rango.piso && v <= rango.tope };
    });
    return casillas.concat(sobrantes);
  }

  // Los toques se guardan en la caja para poder deshacer aunque se haya salido de ella.
  function contar(caja, grupo, clave) {
    caja[grupo][clave] = (caja[grupo][clave] || 0) + 1;
    caja.toques = (caja.toques || []).concat([[grupo, clave]]).slice(-500);
  }

  function deshacer(caja) {
    const t = (caja.toques || []).pop();
    if (t && --caja[t[0]][t[1]] <= 0) delete caja[t[0]][t[1]];
  }

  function validarOP(op) {
    const errores = [];
    if (!String(op.op || '').trim()) errores.push('Falta el número de OP.');
    if (!positivo(op.largo)) errores.push('Falta el largo de malla.');
    if (op.ancho !== null) {
      if (!positivo(op.ancho)) errores.push('Escribe el ancho de malla o N/A.');
      else if (!positivo(op.etiqueta)) errores.push('Falta el ancho de la etiqueta.');
      else if (rangoAncho(op.ancho, op.etiqueta).tope < mil(op.ancho)) {
        errores.push('La etiqueta es muy chica: tiene que medir al menos ½" más que el ancho de malla.');
      }
    }
    return errores;
  }

  // El factor es el peso en kg de 100 piezas.
  function piezas(peso, factor) {
    if (!positivo(peso) || !positivo(factor)) return null;
    return Math.round(peso / factor * 100) || null;
  }

  const aMedir = pz => Math.ceil(pz / 50); // 20 por cada 1,000

  function medicion(cuentas, rango) {
    let total = 0, dentro = 0;
    Object.entries(cuentas || {}).forEach(([clave, n]) => {
      total += n;
      if (/^\d+$/.test(clave) && Number(clave) >= rango.piso && Number(clave) <= rango.tope) dentro += n;
    });
    const color = !total ? null : dentro * 100 >= 90 * total ? 'verde' : dentro * 100 >= 50 * total ? 'amarillo' : 'rojo';
    return { total, dentro, pct: total ? Math.floor(dentro * 100 / total) : null, color };
  }

  function resultadoCaja(op, caja) {
    const pz = piezas(caja.peso, caja.factor);
    const muestra = pz === null ? null : aMedir(pz);
    const largo = medicion(caja.largo, rangoLargo(op.largo));
    const ancho = op.ancho === null ? null : medicion(caja.ancho, rangoAncho(op.ancho, op.etiqueta));
    const partes = [['largo', largo], ['ancho', ancho]].filter(p => p[1]);
    let motivo = '';
    if (muestra === null) motivo = 'Faltan el factor y el peso.';
    else {
      const falta = partes.find(p => p[1].total < muestra);
      const mal = partes.find(p => p[1].color !== 'verde');
      if (falta) motivo = 'Faltan ' + (muestra - falta[1].total) + ' piezas de ' + falta[0] + '.';
      else if (mal) motivo = 'El ' + mal[0] + ' no está en verde.';
    }
    return { piezas: pz, aMedir: muestra, largo, ancho, puedeLiberar: !motivo, motivo };
  }

  const Logica = { DEFECTOS, leerNumero, rangoLargo, rangoAncho, casillasLargo, casillasAncho,
    validarOP, piezas, aMedir, medicion, resultadoCaja, casillasConSobrantes, contar, deshacer };
  if (typeof module === 'object' && module.exports) module.exports = Logica;
  else global.Logica = Logica;
})(this);
