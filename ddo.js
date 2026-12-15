/* ❄️ ثلج فقط — بلا صوت  (ملف خارجي: ارفعه على catbox) */
(function () {
  if (window.__snowLoaded) return;
  window.__snowLoaded = true;

  // مكان وضع الزر = نفس مكان وسم <script> في الملف الرئيسي
  var anchor = document.currentScript;

  // ===== ستايل الزر =====
  var st = document.createElement('style');
  st.textContent =
    '#snow-btn{position:absolute;top:90px;left:15px;width:28px;height:28px;border-radius:50%;' +
    'background:rgba(18,18,28,.92);border:1.5px solid #00ffcc;color:#fff;font-size:12px;' +
    'display:flex;align-items:center;justify-content:center;z-index:95;cursor:pointer;' +
    'backdrop-filter:blur(6px);box-shadow:0 2px 10px rgba(0,255,204,.4);pointer-events:auto;' +
    'transition:transform .15s ease,border-color .2s ease;user-select:none;-webkit-user-select:none;' +
    'touch-action:manipulation}#snow-btn:active{transform:scale(.90)}';
  document.head.appendChild(st);

  // ===== الزر =====
  function mountBtn() {
    if (document.getElementById('snow-btn')) return;
    var b = document.createElement('div');
    b.id = 'snow-btn';
    b.title = 'الثلج';
    b.textContent = '\u2744\uFE0F';
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(b, anchor);
    else document.body.appendChild(b);
  }
  mountBtn();


  function SNOW_INIT(autoStart) {
    var COUNT  = 4200;         // عدد الندف (قلّله لثلج أخف، زيّده لثلج أكثف)
    var UP     = 50;           // ارتفاع الثلج فوق اللاعب (م)
    var DOWN   = 12;           // عمق الثلج تحت اللاعب (م)
    var PY     = UP + DOWN;    // دورة الثلج العمودية
    var PYH    = PY / 2;
    var YC     = (UP - DOWN) / 2;   // مركز النافذة العمودية نسبةً للاعب
    var P      = 140;          // دورة الثلج (م): عالم دائري ثابت حول اللاعب بالأفقي والعمودي
    var HALF   = P / 2;
    var FALL   = 0.07;         // سرعة السقوط لكل فريم (60fps)
    var SWAY   = 0.018;
    var CS     = 1;            // حجم خلية خريطة الارتفاعات (م)
    var N      = P / CS;
    var NEAR   = 18;           // نصف قطر المنطقة القريبة (تتحدّث أسرع)
    var FADE_H = 0.6;          // ارتفاع التلاشي قبل الاصطدام بالسطح (م)

    // ===== نسيج رقاقة ثلج =====
    var SIZE = 128;
    var cvs = document.createElement('canvas');
    cvs.width = cvs.height = SIZE;
    var cx = cvs.getContext('2d');
    var mid = SIZE / 2;

    var g = cx.createRadialGradient(mid, mid, 0, mid, mid, mid * 0.7);
    g.addColorStop(0.00, 'rgba(255,255,255,1.00)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.98)');
    g.addColorStop(0.85, 'rgba(230,240,255,0.55)');
    g.addColorStop(1.00, 'rgba(200,220,255,0.00)');
    cx.fillStyle = g;
    cx.beginPath();
    cx.arc(mid, mid, mid * 0.7, 0, Math.PI * 2);
    cx.fill();

    cx.strokeStyle = 'rgba(255,255,255,0.95)';
    cx.lineWidth = 3;
    cx.lineCap = 'round';
    for (var k = 0; k < 6; k++) {
      var a = k * Math.PI / 3;
      var ex = mid + Math.cos(a) * mid * 0.85;
      var ey = mid + Math.sin(a) * mid * 0.85;
      cx.beginPath(); cx.moveTo(mid, mid); cx.lineTo(ex, ey); cx.stroke();

      var fx = mid + Math.cos(a) * mid * 0.55;
      var fy = mid + Math.sin(a) * mid * 0.55;
      cx.beginPath(); cx.moveTo(fx, fy);
      cx.lineTo(fx + Math.cos(a + 0.7) * 14, fy + Math.sin(a + 0.7) * 14);
      cx.stroke();
      cx.beginPath(); cx.moveTo(fx, fy);
      cx.lineTo(fx + Math.cos(a - 0.7) * 14, fy + Math.sin(a - 0.7) * 14);
      cx.stroke();
    }

    var tex = new THREE.CanvasTexture(cvs);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;

    // ===== أدوات العالم (تعمل بالأداة وبالتصدير) =====
    function getGroups() {
      if (typeof importedModelGroups !== 'undefined' && importedModelGroups) return importedModelGroups;
      if (typeof expModelGroups !== 'undefined' && expModelGroups) return expModelGroups;
      return [];
    }
    var _c = { x: 0, y: 1.8, z: 0 };
    function getCenter() {
      if (typeof camera !== 'undefined' && camera && camera.position) {
        _c.x = camera.position.x; _c.y = camera.position.y; _c.z = camera.position.z;
      } else if (typeof player !== 'undefined' && player && player.pos) {
        _c.x = player.pos.x; _c.y = player.pos.y; _c.z = player.pos.z;
      }
      return _c;
    }
    function mod(a, n) { return ((a % n) + n) % n; }

    // ===== Geometry =====
    var geo = new THREE.BufferGeometry();
    var pos   = new Float32Array(COUNT * 3);
    var sizeA = new Float32Array(COUNT);
    var phase = new Float32Array(COUNT);
    var speed = new Float32Array(COUNT);
    var fadeA = new Float32Array(COUNT);

    var c0 = getCenter();
    for (var i = 0; i < COUNT; i++) {
      pos[i*3]     = c0.x + (Math.random() - 0.5) * P;
      pos[i*3 + 1] = Math.max(0, c0.y - DOWN) + Math.random() * (c0.y + UP - Math.max(0, c0.y - DOWN));
      pos[i*3 + 2] = c0.z + (Math.random() - 0.5) * P;
      sizeA[i] = 0.6 + Math.random() * 1.2;
      phase[i] = Math.random() * Math.PI * 2;
      speed[i] = 0.7 + Math.random() * 0.6;
      fadeA[i] = 1;
    }
    var posAttr  = new THREE.BufferAttribute(pos, 3);
    var fadeAttr = new THREE.BufferAttribute(fadeA, 1);
    if (posAttr.setUsage)  posAttr.setUsage(THREE.DynamicDrawUsage);
    if (fadeAttr.setUsage) fadeAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('aSize',    new THREE.BufferAttribute(sizeA, 1));
    geo.setAttribute('aPhase',   new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aFade',    fadeAttr);

    // ===== Shader =====
    var vShader = [
      'attribute float aSize;',
      'attribute float aPhase;',
      'attribute float aFade;',
      'uniform vec3 uCenter;',
      'uniform float uHalf;',
      'uniform float uYC;',
      'uniform float uYH;',
      'varying float vPhase;',
      'varying float vDist;',
      'varying float vA;',
      'void main() {',
      '  vPhase = aPhase;',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  vDist = -mv.z;',
      '  vec3 r = position - uCenter;',
      '  float eh = max(abs(r.x), abs(r.z));',
      '  float ev = abs(r.y - uYC) / uYH;',
      '  vA = aFade * (1.0 - smoothstep(uHalf * 0.62, uHalf * 0.98, eh)) * (1.0 - smoothstep(0.80, 0.98, ev)) * smoothstep(2.0, 7.0, vDist);',
      '  gl_Position = projectionMatrix * mv;',
      '  float s = aSize * 650.0 / max(vDist, 1.0);',
      '  gl_PointSize = clamp(s, 2.0, 36.0);',
      '}'
    ].join('\n');

    var fShader = [
      'uniform sampler2D uTex;',
      'uniform float uTime;',
      'varying float vPhase;',
      'varying float vDist;',
      'varying float vA;',
      'void main() {',
      '  vec4 c = texture2D(uTex, gl_PointCoord);',
      '  if (c.a < 0.02) discard;',
      '  float tw = 0.9 + 0.1 * sin(uTime * 2.0 + vPhase * 6.28);',
      '  float fog = 1.0 - clamp((vDist - 80.0) / 200.0, 0.0, 0.5);',
      '  float al = c.a * tw * fog * vA;',
      '  if (al < 0.01) discard;',
      '  gl_FragColor = vec4(1.0, 1.0, 1.0, al);',
      '}'
    ].join('\n');

    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTex:    { value: tex },
        uTime:   { value: 0 },
        uCenter: { value: new THREE.Vector3(c0.x, c0.y, c0.z) },
        uHalf:   { value: HALF },
        uYC:     { value: YC },
        uYH:     { value: PYH }
      },
      vertexShader: vShader,
      fragmentShader: fShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false
    });

    var points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.visible = false;
    scene.add(points);

    // ===== خريطة الارتفاعات: أعلى سطح فوق كل خلية (الأرض = 0) =====
    var H = new Float32Array(N * N);
    var boxMap = new WeakMap();
    var boxes = [];
    var hadBoxes = false;
    var tmpBox = new THREE.Box3();

    function sigOf(gr) {
      var p = gr.position, q = gr.quaternion, s = gr.scale;
      return p.x*1.1 + p.y*2.3 + p.z*3.7 + q.x*5.1 + q.y*7.3 + q.z*11.1 + q.w*13.7 + s.x*17.3 + s.y*19.9 + s.z*23.1;
    }

    function refreshBoxes() {
      var gs = getGroups();
      boxes = [];
      for (var i = 0; i < gs.length; i++) {
        var gr = gs[i];
        if (!gr || gr.visible === false) continue;
        var rec = boxMap.get(gr);
        if (!rec) { rec = { sig: NaN, ok: false }; boxMap.set(gr, rec); }
        var sg = sigOf(gr);
        if (rec.sig !== sg) {
          rec.sig = sg;
          gr.updateMatrixWorld(true);
          tmpBox.makeEmpty();
          tmpBox.setFromObject(gr);
          if (tmpBox.isEmpty() || !isFinite(tmpBox.max.y) || !isFinite(tmpBox.min.x)) {
            rec.ok = false;
          } else {
            rec.ok = true;
            rec.x0 = tmpBox.min.x; rec.x1 = tmpBox.max.x;
            rec.z0 = tmpBox.min.z; rec.z1 = tmpBox.max.z;
            rec.y1 = tmpBox.max.y;
          }
        }
        if (rec.ok && rec.y1 > 0) boxes.push({ g: gr, x0: rec.x0, x1: rec.x1, z0: rec.z0, z1: rec.z1, y1: rec.y1 });
      }
    }

    var rc = new THREE.Raycaster();
    var _o = new THREE.Vector3();
    var _d = new THREE.Vector3(0, -1, 0);
    var cands = [];

    function computeCell(gx, gz) {
      var x = (gx + 0.5) * CS, z = (gz + 0.5) * CS;
      cands.length = 0;
      var top = -Infinity;
      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i];
        if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) {
          cands.push(b.g);
          if (b.y1 > top) top = b.y1;
        }
      }
      var h = 0;
      if (cands.length) {
        _o.set(x, top + 1, z);
        rc.set(_o, _d);
        rc.far = top + 2;
        var hits = rc.intersectObjects(cands, true);
        if (hits.length) h = Math.max(0, hits[0].point.y);
      }
      H[mod(gx, N) + mod(gz, N) * N] = h;
    }

    var nearPtr = 0, farPtr = 0;
    var NW = 2 * NEAR + 1;
    function updateHeights(ccx, ccz) {
      if (boxes.length === 0) {
        if (hadBoxes) { H.fill(0); hadBoxes = false; }
        return;
      }
      hadBoxes = true;
      var t0 = performance.now();
      var k, r, gx, gz;
      for (k = 0; k < 350; k++) {
        r = nearPtr++; if (nearPtr >= NW * NW) nearPtr = 0;
        gx = ccx - NEAR + (r % NW);
        gz = ccz - NEAR + ((r / NW) | 0);
        computeCell(gx, gz);
        if ((k & 3) === 3 && performance.now() - t0 > 1.2) break;
      }
      var lox = ccx - N / 2, loz = ccz - N / 2;
      for (k = 0; k < 500; k++) {
        r = farPtr++; if (farPtr >= N * N) farPtr = 0;
        var sx = r % N, sz = (r / N) | 0;
        gx = lox + mod(sx - lox, N);
        gz = loz + mod(sz - loz, N);
        computeCell(gx, gz);
        if ((k & 3) === 3 && performance.now() - t0 > 2.6) break;
      }
    }

    // ===== الحالة =====
    var enabled = !!autoStart;
    var time = 0;
    var lastT = 0;
    var frameN = 0;
    points.visible = enabled;
    refreshBoxes();

    // ===== الحلقة =====
    function tick() {
      requestAnimationFrame(tick);
      if (!enabled) { lastT = 0; return; }

      var now = performance.now();
      if (!lastT) lastT = now;
      var dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      var f = dt * 60;
      time += dt;
      mat.uniforms.uTime.value = time;

      var c = getCenter();
      var px = c.x, py = c.y, pz = c.z;
      mat.uniforms.uCenter.value.set(px, py, pz);

      if ((frameN++ % 12) === 0) refreshBoxes();
      updateHeights(Math.floor(px / CS), Math.floor(pz / CS));

      var windX = (Math.sin(time * 0.4) * SWAY + Math.sin(time * 1.1) * 0.006) * f;
      var windZ = Math.cos(time * 0.35) * SWAY * 0.7 * f;

      var arr = posAttr.array;
      var fa  = fadeAttr.array;

      for (var j = 0; j < COUNT; j++) {
        var i3 = j * 3;
        var x = arr[i3]     + windX + Math.sin(time * 1.4 + phase[j]) * 0.007 * f;
        var y = arr[i3 + 1] - FALL * speed[j] * f;
        var z = arr[i3 + 2] + windZ + Math.cos(time * 1.1 + phase[j]) * 0.006 * f;

        // عالم دائري ثابت: الندفة تبقى بمكانها بالعالم وتُلَفّ فقط لأقرب نسخة حول اللاعب
        x -= P * Math.floor((x - px + HALF) / P);
        y -= PY * Math.floor((y - py - YC + PYH) / PY);
        z -= P * Math.floor((z - pz + HALF) / P);

        // الاصطدام بأعلى سطح تحتها (مجسم أو الأرض)
        var h = H[mod(Math.floor(x / CS), N) + mod(Math.floor(z / CS), N) * N];
        var fd = (y - h) / FADE_H;
        if (fd <= 0) {
          x = px + (Math.random() - 0.5) * P * 0.98;
          z = pz + (Math.random() - 0.5) * P * 0.98;
          y = py + YC + PYH * (0.93 + Math.random() * 0.06);
          fd = 1;
        } else if (fd > 1) fd = 1;

        arr[i3] = x; arr[i3 + 1] = y; arr[i3 + 2] = z;
        fa[j] = fd;
      }
      posAttr.needsUpdate = true;
      fadeAttr.needsUpdate = true;
    }
    tick();

    // ===== الزر =====
    var btn = document.getElementById('snow-btn');
    if (btn) {
      function updateBtn() {
        if (enabled) {
          btn.style.borderColor = '#aad8ff';
          btn.style.boxShadow = '0 2px 10px rgba(170, 216, 255, 0.75)';
          btn.title = 'الثلج: مفعّل';
        } else {
          btn.style.borderColor = '#00ffcc';
          btn.style.boxShadow = '0 2px 10px rgba(0, 255, 204, 0.4)';
          btn.title = 'الثلج: متوقف';
        }
      }
      function toggle() {
        enabled = !enabled;
        points.visible = enabled;
        updateBtn();
      }
      ['touchstart','touchend','touchmove','mousedown','mouseup','click'].forEach(function(ev) {
        btn.addEventListener(ev, function(e){ e.stopPropagation(); }, { passive: false });
      });
      btn.addEventListener('touchstart', function(e) {
        e.preventDefault(); e.stopPropagation(); toggle();
      }, { passive: false });
      btn.addEventListener('click', function(e) {
        e.preventDefault(); e.stopPropagation(); toggle();
      });
      updateBtn();
    }

    window.__snowEnabled = function() { return enabled; };
  }

  // ===== بالأداة =====
  if (typeof scene === 'undefined' || typeof THREE === 'undefined') {
    var n = 0;
    var iv = setInterval(function() {
      n++;
      if (typeof scene !== 'undefined' && typeof THREE !== 'undefined') {
        clearInterval(iv); SNOW_INIT(false);
      } else if (n > 80) clearInterval(iv);
    }, 100);
  } else {
    SNOW_INIT(false);
  }

  // ===== بالتصدير =====
  var NativeBlob = window.Blob;
  var SNOW_SOURCE = '(' + SNOW_INIT.toString() + ')(true);';
  var SNOW_INJECT = '<scr' + 'ipt>' + SNOW_SOURCE + '<\/scr' + 'ipt>';

  window.Blob = class extends NativeBlob {
    constructor(parts, options) {
      if (options && options.type && options.type.indexOf('text/html') !== -1 &&
          typeof window.__snowEnabled === 'function' && window.__snowEnabled()) {
        parts = parts.map(function(p) {
          if (typeof p !== 'string') return p;
          var idx = p.lastIndexOf('</body>');
          if (idx !== -1) {
            return p.slice(0, idx) + SNOW_INJECT + '\n' + p.slice(idx);
          }
          return p;
        });
      }
      super(parts, options);
    }
  };

})();
