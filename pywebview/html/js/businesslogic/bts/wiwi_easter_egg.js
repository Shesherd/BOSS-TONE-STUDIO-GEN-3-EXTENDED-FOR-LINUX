//
//  wiwi_easter_egg.js — 🐱 Hidden cat that roams the app
//  Click the tiny house 🏠 at the bottom-right of the System dialog
//

(function() {
  var active = false;
  var cat = null;
  var timer = null;
  var x = 0, y = 0, dir = 1;

  var PATH = 'document/tips/sample/html/en/res/';
  var STATES = {
    sleep: { file: 'sleep.png', dur: 8000, w: 128 },
    walk:  { file: 'walk.png',  dur: 5000, w: 80 },
    meow:  { file: 'meow.png',  dur: 3000, w: 80 },
    play:  { file: 'play.png',  dur: 4000, w: 80 },
    wave:  { file: 'wave.png',  dur: 3000, w: 68 },
  };
  var STATE_KEYS = Object.keys(STATES);
  var IDLE = STATE_KEYS.filter(function(k) { return k !== 'walk'; });

  function css(e, s) { for (var k in s) e.style[k] = s[k]; }

  function setState(name) {
    var s = STATES[name];
    css(cat, {
      backgroundImage: 'url("' + PATH + s.file + '")',
      width: s.w + 'px',
      height: '80px',
    });
    cat.style.transform = dir === -1 ? 'scaleX(-1)' : 'scaleX(1)';
  }

  function move(tx, ty, dur) {
    x = tx; y = ty;
    cat.style.transition = 'left ' + dur + 'ms ease-in-out, top ' + dur + 'ms ease-in-out';
    cat.style.left = x + 'px';
    cat.style.top = y + 'px';
  }

  function rand(min, max) { return min + Math.random() * (max - min); }

  function walk() {
    if (!active) return;
    var vw = window.innerWidth, vh = window.innerHeight;
    var tx = rand(10, vw - 100);
    var ty = rand(50, vh - 120);
    dir = tx > x ? 1 : -1;
    setState('walk');
    move(tx, ty, 5000);
    timer = setTimeout(idle, 5100);
  }

  function idle() {
    if (!active) return;
    // Sleep is 3x more likely than other animations
    var r = Math.random();
    var anim = r < 0.5 ? 'sleep' : IDLE[Math.floor(Math.random() * IDLE.length)];
    setState(anim);
    timer = setTimeout(walk, STATES[anim].dur);
  }

  function show() {
    if (cat) return;
    cat = document.createElement('div');
    cat.id = 'wiwi-cat';
    css(cat, {
      position: 'fixed',
      zIndex: '999999',
      pointerEvents: 'none',
      backgroundSize: 'contain',
      backgroundRepeat: 'no-repeat',
      transition: 'left 2.5s ease-in-out, top 2.5s ease-in-out',
    });
    document.body.appendChild(cat);
    active = true;
    x = rand(10, window.innerWidth - 100);
    y = rand(50, window.innerHeight - 120);
    dir = 1;
    cat.style.left = x + 'px';
    cat.style.top = y + 'px';
    setState('sleep');
    timer = setTimeout(walk, 8000);
  }

  function hide() {
    active = false;
    clearTimeout(timer);
    if (cat && cat.parentNode) {
      css(cat, { transition: 'all 1s ease-in', opacity: '0', transform: 'scale(0.3) rotate(20deg)' });
      var el = cat;
      setTimeout(function() { if (el.parentNode) el.parentNode.removeChild(el); if (cat === el) cat = null; }, 1000);
    }
  }

  function init() {
    var btn = document.createElement('div');
    btn.id = 'wiwi-house-btn';
    btn.textContent = '🏠';
    css(btn, {
      position: 'fixed',
      bottom: '8px',
      right: '10px',
      fontSize: '16px',
      cursor: 'pointer',
      zIndex: '9999',
      opacity: '0',
      userSelect: 'none',
      fontFamily: 'sans-serif',
      lineHeight: '1',
      pointerEvents: 'auto',
    });
    btn.title = '🐱';
    btn.onclick = function(e) {
      e.stopPropagation();
      if (active) hide();
      else show();
    };
    document.body.appendChild(btn);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
