// Panda y zorro: flotan, se arrastran, hacen gestos, avisan y contestan dudas. Basado en el león de Zafiro (leon-vivo.js).
// La app les da la OP y la caja abiertas con window.contextoAyudante() y los avisa con .paso() y .festejar().
// Si algo fallara aquí, la app sigue funcionando sin ellos.
window.AYUDANTES = (() => {
  const CAPAS = Object.fromEntries(['panda-boca', 'panda-cabeza', 'panda-cuerpo', 'panda-mano', 'panda-parpados', 'zorro-boca', 'zorro-cabeza', 'zorro-cola', 'zorro-cuerpo', 'zorro-mano', 'zorro-parpados'].map(n => [n, 'capas/' + n + '.webp']));
  const NOMBRE = { panda: 'Panda', zorro: 'Zorro' };
  const lee = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const pon = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const limita = (v, a, z) => Math.max(a, Math.min(Math.max(a, z), v));
  const cara = de => '<div class="ay-cara"><img alt="" src="' + CAPAS[de + '-cabeza'] + '"></div>';
  let visibles = lee('mc_ay_oculto') !== '1', uso = Date.now(), tecla = 0, hablando = null;

  const panel = document.createElement('div'); panel.id = 'ayPanel'; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Preguntas al panda y al zorro');
  document.body.append(panel);

  // ---------- Cada personaje ----------
  function crear(de, inicio) {
    const e = document.createElement('div'); e.className = 'ay'; e.dataset.de = de; e.dataset.gesto = ''; e.hidden = !visibles;
    const img = c => CAPAS[de + '-' + c] ? '<img class="ay-' + c + '" alt="" draggable="false" src="' + CAPAS[de + '-' + c] + '">' : '';
    e.innerHTML = '<span class="ay-sombra"></span><span class="ay-mov"><span class="ay-flota">' + img('cola') + img('mano') + img('cuerpo') +
      '<span class="ay-cabeza">' + img('cabeza').replace('ay-cabeza', 'ay-cab-img') + img('boca') + img('parpados') + '</span></span></span>' +
      '<span class="ay-fx" aria-hidden="true"><i class="ay-z">z</i><i class="ay-z">z</i><i class="ay-z">Z</i>' +
      [0, 45, 90, 135, 180, 225, 270, 315].map(a => '<i class="ay-chispa" style="--a:' + a + 'deg"></i>').join('') + '</span>' +
      '<button type="button" class="ay-toca" aria-label="' + NOMBRE[de] + ': preguntar (se puede arrastrar)"></button>';
    const globo = document.createElement('div'); globo.className = 'ay-globo'; globo.hidden = true; globo.setAttribute('role', 'status');
    document.body.append(e, globo);
    const toca = e.querySelector('.ay-toca'), clave = 'mc_ay_' + de;
    const DURA = { saluda: 1650, habla: 2500, duda: 900, aprueba: 1500, festeja: 2250, despierta: 900, cae: 650, mira: 3400, pulgar: 2500, colea: 2300, bosteza: 2700 };
    let pos = inicio, tGesto = 0, tArriba = 0, tGlobo = 0, arr = null, movio = false, sigue = Date.now() + 9000 + Math.random() * 9000, ultima = '';
    try { const g = JSON.parse(lee(clave)); if (g && [g.x, g.y].every(n => n >= 0 && n <= 1)) pos = g; } catch (x) { /* posición guardada ilegible */ }
    const libre = () => ({ w: e.offsetWidth, h: e.offsetHeight, x: Math.max(0, document.documentElement.clientWidth - e.offsetWidth - 8), y: Math.max(0, innerHeight - e.offsetHeight - 12) });

    function colocar() {
      const L = libre(); if (!L.w) return;
      const x = 4 + pos.x * L.x, y = 4 + pos.y * L.y;
      e.style.left = x + 'px'; e.style.top = y + 'px';
      if (globo.hidden) return;
      const gw = globo.offsetWidth, gh = globo.offsetHeight, arriba = y - gh - 4;
      globo.style.left = limita(x + L.w / 2 - gw / 2, 8, document.documentElement.clientWidth - gw - 8) + 'px';
      globo.style.top = (arriba >= 8 ? arriba : limita(y + L.h + 4, 8, innerHeight - gh - 8)) + 'px';
    }
    function gesto(n, ms) {
      if (arr && movio && n !== 'cuelga') return;
      clearTimeout(tGesto); e.dataset.gesto = ''; void e.offsetWidth; e.dataset.gesto = n;
      if (ms !== 0) tGesto = setTimeout(() => { e.dataset.gesto = ''; }, ms || DURA[n]);
    }
    function festeja() {                                      // por encima de la ficha un momento, sin tapar los botones
      e.classList.add('arriba'); clearTimeout(tArriba); tArriba = setTimeout(() => e.classList.remove('arriba'), DURA.festeja); gesto('festeja');
    }
    function callar() { clearTimeout(tGlobo); globo.hidden = true; if (hablando === yo) hablando = null; }
    function decir(html, acts, ms, g) {
      hablando = yo; globo.innerHTML = '<button type="button" class="cerrar" aria-label="Cerrar">×</button><div>' + html + '</div><div class="ay-acts"></div>';
      botones(globo.querySelector('.ay-acts'), acts || [], callar); globo.hidden = false; colocar(); gesto(g || 'habla');
      clearTimeout(tGlobo); tGlobo = setTimeout(callar, ms || 9000);
    }
    globo.addEventListener('click', ev => { if (ev.target.closest('.cerrar')) callar(); });

    // Arrastrar (dedo o ratón); un toque sin mover abre las preguntas
    let giro = 0, meta = 0, cuadro = 0;
    const balanceo = () => { giro += (meta - giro) * .18; meta *= .86; e.style.setProperty('--giro', giro.toFixed(2) + 'deg');
      cuadro = arr || Math.abs(giro) > .1 ? requestAnimationFrame(balanceo) : (e.style.setProperty('--giro', '0deg'), 0); };
    toca.addEventListener('pointerdown', ev => { if (ev.button) return; movio = false; const L = libre(); arr = { id: ev.pointerId, mx: ev.clientX, my: ev.clientY, x: pos.x * L.x, y: pos.y * L.y, ux: ev.clientX }; toca.setPointerCapture(ev.pointerId); });
    toca.addEventListener('pointermove', ev => {
      if (!arr || arr.id !== ev.pointerId) return;
      const dx = ev.clientX - arr.mx, dy = ev.clientY - arr.my;
      if (!movio) { if (Math.hypot(dx, dy) < 7) return; movio = true; callar(); gesto('cuelga', 0); if (!cuadro && !quieto) balanceo(); }
      const L = libre(); meta = limita(meta - (ev.clientX - arr.ux) * 1.1, -22, 22); arr.ux = ev.clientX;
      pos = { x: L.x ? limita((arr.x + dx) / L.x, 0, 1) : 0, y: L.y ? limita((arr.y + dy) / L.y, 0, 1) : 0 }; colocar();
    });
    const suelta = ev => { if (!arr || arr.id !== ev.pointerId) return; arr = null; if (movio) { pon(clave, JSON.stringify(pos)); gesto('cae'); setTimeout(() => { movio = false; }, 60); } };
    toca.addEventListener('pointerup', suelta); toca.addEventListener('pointercancel', suelta);
    toca.addEventListener('click', () => { if (movio) { movio = false; return; } abrirPanel(yo); });

    const OCURRENCIAS = ['mira', 'pulgar', 'saluda', 'bosteza'].concat(CAPAS[de + '-cola'] ? ['colea'] : []);
    function latido(h) {                                      // de vez en cuando hace algo; se duerme a los 2 minutos sin uso
      if (e.dataset.gesto || arr) return;
      if (h - uso > 120000) { callar(); gesto('duerme', 0); return; }
      if (h > sigue && h - tecla > 6000) { sigue = h + 15000 + Math.random() * 16000; const op = OCURRENCIAS.filter(o => o !== ultima); ultima = op[Math.floor(Math.random() * op.length)]; gesto(ultima); }
    }
    function mirar(ev) { const c = e.getBoundingClientRect(); if (c.width) e.style.setProperty('--mira', limita((ev.clientX - c.left - c.width / 2) / 90, -4, 4).toFixed(1) + 'deg'); }
    const yo = { de, e, colocar, gesto, festeja, decir, callar, latido, mirar, ver: v => { e.hidden = !v; if (!v) callar(); else colocar(); },
      despertar: () => { if (e.dataset.gesto === 'duerme') { sigue = Date.now() + 12000; gesto('despierta'); } } };
    return yo;
  }
  const panda = crear('panda', { x: 0, y: 1 }), zorro = crear('zorro', { x: 1, y: 1 }), LOS2 = { panda, zorro }, ambos = [panda, zorro];

  // ---------- Panel de preguntas ----------
  let quien = panda;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function mensaje(html, yo) {
    const m = document.createElement('div'); m.className = 'ay-msj' + (yo ? ' yo' : '');
    m.innerHTML = (yo ? '' : cara(quien.de)) + '<div>' + html + '</div>';
    const chat = panel.querySelector('.ay-chat'); chat.append(m);
    chat.scrollTop = chat.scrollHeight;
  }
  function preguntar(t) {
    t = t.trim(); if (!t) return;
    mensaje(esc(t), true);
    const r = Preguntas.responder(t, window.contextoAyudante());
    mensaje(r.t); quien.gesto(r.id === 'nose' ? 'duda' : 'habla');
  }
  function abrirPanel(p) {
    quien = p; ambos.forEach(x => x.callar());
    panel.innerHTML = '<div class="ay-cab">' + cara('panda') + cara('zorro') + '<b>¿En qué te ayudamos?</b><button type="button" data-ay="cerrar" aria-label="Cerrar">×</button></div>' +
      '<div class="ay-chat"></div><div class="ay-sug">' + Preguntas.PREGUNTAS.filter(x => x.sug).map(x => '<button type="button" data-q="' + esc(x.q) + '">' + esc(x.q) + '</button>').join('') + '</div>' +
      '<form><input name="q" autocomplete="off" placeholder="Escribe tu duda…" aria-label="Escribe tu duda"><button type="submit">Enviar</button></form>' +
      '<div class="ay-pie"><span>Respuestas fijas de la app</span><button type="button" data-ay="esconder">Esconder a los dos</button></div>';
    panel.hidden = false; document.body.classList.add('ay-panel-abierto');
    mensaje('¡Hola! Soy el ' + p.de + '. Elige una pregunta o escribe tu duda.');
    p.gesto('saluda');
  }
  function cerrarPanel() { panel.hidden = true; document.body.classList.remove('ay-panel-abierto'); }
  panel.addEventListener('submit', ev => { ev.preventDefault(); const i = ev.target.q; preguntar(i.value); i.value = ''; });
  panel.addEventListener('click', ev => {
    const q = ev.target.closest('[data-q]'), b = ev.target.closest('[data-ay]');
    if (q) preguntar(q.dataset.q);
    if (b && b.dataset.ay === 'cerrar') cerrarPanel();
    if (b && b.dataset.ay === 'esconder') { cerrarPanel(); mostrar(false); }
  });

  function mostrar(v) { visibles = v; pon('mc_ay_oculto', v ? '0' : '1'); document.body.classList.toggle('con-ayudantes', v); ambos.forEach(x => x.ver(v)); if (v) ambos.forEach(x => x.gesto('saluda')); }
  document.getElementById('bAyud').addEventListener('click', () => { if (visibles) cerrarPanel(); mostrar(!visibles); });
  document.body.classList.toggle('con-ayudantes', visibles);

  // ---------- Vida propia ----------
  const activo = () => { uso = Date.now(); ambos.forEach(x => x.despertar()); };
  addEventListener('pointerdown', activo, true); addEventListener('keydown', () => { tecla = Date.now(); activo(); }, true);
  addEventListener('resize', () => ambos.forEach(x => x.colocar()));
  if (!quieto) {
    let c = 0; addEventListener('pointermove', ev => { uso = Date.now(); if (ev.pointerType === 'mouse' && !c) c = requestAnimationFrame(() => { c = 0; ambos.forEach(x => { x.despertar(); x.mirar(ev); }); }); }, { passive: true });
  }
  setInterval(() => { if (visibles && !document.hidden && !quieto && panel.hidden) ambos.forEach(x => x.latido(Date.now())); }, 1000);
  ambos.forEach(x => x.colocar());
  return {
    paso() { if (visibles) ambos.forEach(x => x.gesto('aprueba')); },
    festejar() { if (visibles) ambos.forEach(x => x.festeja()); }
  };
})();
