/* ===== Diseño de Navidad (nieve, luces y cartel) =====
   Para quitarlo: borra las 2 líneas que dicen "navidad" en index.html. */
(function () {
  function idioma() {
    var l = document.documentElement.lang;
    return l === 'en' ? 'en' : 'es';
  }
  // --- Cartel "Felices Fiestas" (se traduce solo con el botón Español / English) ---
  var vista = document.getElementById('vistaRegistro');
  if (vista) {
    var c = document.createElement('div');
    c.className = 'nvCartel';
    c.innerHTML = '<span class="ac i">🎄</span><span class="ac d">🎁</span>' +
      '<div class="t1">Feliz Navidad</div>' +
      '<div class="t2">Celebra las fiestas en Villa Medusa</div>';
    vista.insertBefore(c, vista.firstChild);
    var t1 = c.querySelector('.t1'), t2 = c.querySelector('.t2');
    function pintar() {
      var en = idioma() === 'en';
      t1.textContent = en ? 'Merry Christmas' : 'Feliz Navidad';
      t2.textContent = en ? 'Celebrate the holidays at Villa Medusa' : 'Celebra las fiestas en Villa Medusa';
    }
    pintar();
    new MutationObserver(pintar).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }

  // --- Luces de Navidad colgando arriba ---
  var header = document.querySelector('header.top');
  if (header) {
    var luces = document.createElement('div');
    luces.className = 'nvLuces';
    luces.setAttribute('aria-hidden', 'true');
    header.insertBefore(luces, header.firstChild);
    function ponerLuces() {
      var w = luces.clientWidth || 360, paso = 34, n = Math.ceil(w / paso), html = '', d = 'M 0 6';
      var colores = ['r', 'g', 'v', 'b'];
      for (var i = 0; i < n; i++) {
        var x0 = i * paso, xm = x0 + paso / 2;
        d += ' Q ' + xm + ' 18 ' + (x0 + paso) + ' 6';
        html += '<span class="f ' + colores[i % 4] + '" style="left:' + (xm - 5.5) + 'px;top:15px;animation-delay:' + ((i * 0.37) % 2.4).toFixed(2) + 's"></span>';
      }
      luces.innerHTML = '<svg width="' + w + '" height="46"><path d="' + d + '" fill="none" stroke="#3a4a2e" stroke-width="2"/></svg>' + html;
    }
    ponerLuces();
    window.addEventListener('resize', ponerLuces);
  }

  // --- Nieve cayendo ---
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var cv = document.createElement('canvas');
  cv.id = 'nvNieve';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  var ctx = cv.getContext('2d'), W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2), copos = [];
  function medir() {
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  medir();
  window.addEventListener('resize', medir);
  var N = Math.round(Math.min(70, Math.max(35, W / 8)));
  function nuevo(arriba) {
    return { x: Math.random() * W, y: arriba ? -10 : Math.random() * H, r: 1 + Math.random() * 2.6,
      v: 0.4 + Math.random() * 0.9, a: Math.random() * Math.PI * 2, o: 0.45 + Math.random() * 0.5 };
  }
  for (var i = 0; i < N; i++) copos.push(nuevo(false));
  function cuadro() {
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < copos.length; i++) {
      var p = copos[i];
      p.y += p.v; p.a += 0.01; p.x += Math.sin(p.a) * 0.4;
      if (p.y > H + 10) copos[i] = p = nuevo(true);
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,255,255,' + p.o + ')';
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(cuadro);
  }
  requestAnimationFrame(cuadro);
})();
