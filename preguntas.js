// Lo que saben el panda y el zorro: respuestas fijas (sin internet ni inteligencia artificial).
(function (global) {
  const L = global.Logica;   // ctx = { op, caja }: lo que esté abierto
  const pulg = m => (m % 100 === 0 ? (m / 1000).toFixed(1).replace('.0', '') : String(m / 1000)) + '"';

  // k: palabras clave (se comparan sus primeras 5 letras). sug: sale como botón.
  const PREGUNTAS = [
    { id: 'abrir', q: '¿Cómo abro una OP?', sug: 1, k: 'abro abrir nueva empiezo empezar inicio iniciar',
      t: () => 'En el inicio escribe el <b>número de OP</b> y toca <b>Abrir OP</b> (necesita señal). Si es nueva, pon ítem, largo, ancho (o N/A) y ancho de etiqueta. Si ya existe, se carga con sus cajas.' },
    { id: 'contar', q: '¿Cómo capturo una caja?', sug: 1, k: 'capturo capturar caja bolsa cuento anoto llenar toco casilla',
      t: () => 'En la OP toca <b>+ Nueva caja o bolsa</b>, pon caja, máquina, operador, factor y peso. Después toca la casilla de la medida de cada pieza: <b>un toque es una pieza</b>.' },
    { id: 'medir', q: '¿Cuántas piezas mido?', sug: 1, k: 'cuantas piezas mido medir muestra faltan llevo',
      t: c => {
        const r = c.op && c.caja && L.resultadoCaja(c.op, c.caja);
        if (!r || r.aMedir === null) return 'Son <b>20 por cada 1,000</b> piezas de la caja. La app lo calcula al poner el <b>factor</b> y el <b>peso</b>.';
        return 'En esta caja mide <b>' + r.aMedir + '</b> piezas. De largo llevas ' + r.largo.total + (r.ancho ? ' y de ancho ' + r.ancho.total : '') + '.';
      } },
    { id: 'tolerancia', q: '¿Cuál es la tolerancia?', sug: 1, k: 'tolerancia rango medida especificacion largo ancho sombreada gris',
      t: c => {
        if (!c.op) return '<b>Largo:</b> de ½" menos a 1" más.<br><b>Ancho:</b> de 1" menos a 1" más, sin pasar de la etiqueta menos ½".<br>Las casillas <b>sombreadas</b> son las buenas.';
        const l = L.rangoLargo(c.op.largo), a = c.op.ancho === null ? null : L.rangoAncho(c.op.ancho, c.op.etiqueta);
        return 'En esta OP:<br><b>Largo:</b> de ' + pulg(l.piso) + ' a ' + pulg(l.tope) + '.<br><b>Ancho:</b> ' + (a ? 'de ' + pulg(a.piso) + ' a ' + pulg(a.tope) : 'N/A') + '.<br>Las casillas <b>sombreadas</b> son las buenas.';
      } },
    { id: 'liberar', q: '¿Por qué no me deja liberar?', sug: 1, k: 'deja liberar libero liberada boton apagado puedo',
      t: c => {
        const r = c.op && c.caja && c.caja.estado !== 'liberada' && L.resultadoCaja(c.op, c.caja);
        if (r && r.motivo) return r.motivo + ' Para liberar hay que medir todas las piezas y que todo esté en verde.';
        if (r) return 'Esta caja ya se puede liberar: toca <b>Liberar</b>. Si ves un defecto que no debe pasar, toca <b>Retener</b>.';
        return 'Para liberar hay que medir <b>todas</b> las piezas que pide la app y que largo y ancho estén en <b>verde</b>.';
      } },
    { id: 'colores', q: '¿Qué significan los colores?', sug: 1, k: 'colores color verde amarillo rojo porcentaje semaforo',
      t: () => '<b>Verde:</b> 90 % o más en medida.<br><b>Amarillo:</b> de 50 % a menos de 90 %.<br><b>Rojo:</b> menos de 50 %.<br>Con amarillo o rojo la caja se retiene.' },
    { id: 'defectos', q: '¿Y si veo un defecto?', sug: 1, k: 'defecto defectos venas agujeros mancha sucia retener retengo cuarentena',
      t: () => 'Toca el defecto una vez por cada pieza que lo tenga. <b>Tú decides</b> si la caja se retiene; si la retienes, lleva etiqueta amarilla. Ya depurada, toca <b>Revisar de nuevo</b>.' },
    { id: 'corregir', q: '¿Cómo corrijo algo?', sug: 1, k: 'corrijo corregir equivoque error borrar quitar deshacer mal editar cambiar',
      t: () => '<b>Deshacer último toque</b> quita lo último que contaste. Si la caja ya está cerrada, toca <b>Corregir esta captura</b>. Las medidas de la OP, con <b>Corregir medidas</b> (necesita señal).' },
    { id: 'cerrar', q: '¿Cómo cierro mi turno?', sug: 1, k: 'cierro cerrar turno termino terminar final relevo otra companera',
      t: () => '<b>Cerrar mi turno:</b> envía todo y la OP queda abierta para la siguiente inspectora.<br><b>Terminar OP:</b> sólo cuando ya acabó la producción (se toca dos veces).<br>Los dos necesitan señal.' },
    { id: 'senal', q: '¿Qué pasa si no hay señal?', sug: 1, k: 'senal internet wifi datos red pendiente enviar envia enviado',
      t: () => 'Sigue contando: todo se guarda en el teléfono. Arriba dice cuántas faltan <b>por enviar</b> y se mandan solas. Para abrir o terminar una OP sí se necesita señal.' }
  ];

  const VACIAS = new Set('que como cual cuales para por con sin los las una uno del este esta eso hay ser son quiero puedo debo hago hacer mis sus nos muy mas pero favor porfa algo'.split(' '));
  const raices = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/).filter(w => (w.length > 2 || w === 'op') && !VACIAS.has(w)).map(w => w.slice(0, 5));

  // Respuesta a lo que escribió la persona.
  function responder(texto, ctx) {
    const pide = new Set(raices(texto)), igual = raices(texto).join(' ');
    let mejor = null, puntos = 0;
    if (pide.size) PREGUNTAS.forEach(p => {
      const claves = new Set(raices(p.k));
      let n = 0; pide.forEach(w => { if (claves.has(w)) n++; });
      if (raices(p.q).join(' ') === igual) n += 10;          // la pregunta tal cual (botón)
      if (n > puntos) { puntos = n; mejor = p; }
    });
    if (!mejor) return { id: 'nose', t: 'Eso no me lo sé. Elige una de las preguntas de abajo o pregúntale a tu supervisor.' };
    return { id: mejor.id, t: mejor.t(ctx) };
  }

  const Preguntas = { PREGUNTAS, responder };
  if (typeof module === 'object' && module.exports) module.exports = Preguntas;
  else global.Preguntas = Preguntas;
})(typeof window === 'object' ? window : globalThis);
