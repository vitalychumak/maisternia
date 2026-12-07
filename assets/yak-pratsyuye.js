// Жива картинка «Як картина виконує твоє правило»: рамочка йде від пікселя до пікселя,
// поруч — що піксель питає і що відповідає правило. Вставляється в <div data-yak></div>.
(function () {
  const N = 16, BLUE = '#2f6bff', YELLOW = '#ffd23f';
  const rule = (x) => x < 8;                         // якщо x < 8 — синій, інакше — жовтий
  document.querySelectorAll('[data-yak]').forEach(box => {
    box.innerHTML = `
      <div class="yak">
        <canvas width="320" height="320" aria-label="Маленька панель 16 на 16: рамочка обходить пікселі по черзі"></canvas>
        <div class="yak-side">
          <div class="yak-rule"><b>Правило:</b><br>якщо <b>x &lt; 8</b> — фарбуй у <span style="color:${BLUE}">синій</span>,<br>інакше — у <span style="color:#b38600">жовтий</span>.</div>
          <div class="yak-bubble" aria-live="polite"></div>
          <div class="yak-btns"><button type="button" class="btn ghost" data-s="1">Повільно</button><button type="button" class="btn ghost" data-s="12">Швидше</button><button type="button" class="btn ghost" data-s="0">Як справжня картина</button></div>
          <p class="yak-note"></p>
        </div>
      </div>`;
    const cv = box.querySelector('canvas'), ctx = cv.getContext('2d'), S = cv.width / N;
    const bubble = box.querySelector('.yak-bubble'), note = box.querySelector('.yak-note');
    const done = new Array(N * N).fill(false);
    let i = 0, speed = 1, acc = 0, last = performance.now(), passes = 0;
    function paint() {
      ctx.fillStyle = '#0b0b10'; ctx.fillRect(0, 0, cv.width, cv.height);
      for (let k = 0; k < N * N; k++) {
        const x = k % N, y = Math.floor(k / N);
        ctx.fillStyle = done[k] ? (rule(x) ? BLUE : YELLOW) : '#22232b';
        ctx.beginPath(); ctx.arc(x * S + S / 2, y * S + S / 2, S * 0.38, 0, 6.2832); ctx.fill();
      }
      if (speed !== 0) {
        const x = i % N, y = Math.floor(i / N);
        ctx.strokeStyle = '#ff4fa3'; ctx.lineWidth = 3; ctx.strokeRect(x * S + 1.5, y * S + 1.5, S - 3, S - 3);
      }
    }
    function say() {
      if (speed === 0) {
        bubble.innerHTML = 'Справжня картина питає <b>всі 4 096 пікселів</b> — і так <b>30 разів за секунду</b>. Тому ми бачимо цілу картинку одразу.';
        return;
      }
      const x = i % N, y = Math.floor(i / N), c = rule(x);
      bubble.innerHTML = `Піксель <b>x = ${x}, y = ${y}</b> питає: «Якого я кольору?»<br>Правило: ${x} ${c ? '&lt;' : 'не менше за'} 8 → <b style="color:${c ? BLUE : '#b38600'}">${c ? 'синій' : 'жовтий'}</b>`;
    }
    function step(now) {
      const dt = now - last; last = now;
      if (speed === 0) { done.fill(true); paint(); say(); requestAnimationFrame(step); return; }
      acc += dt * speed / 600;                   // повільно — ~1,7 пікселя за секунду
      while (acc >= 1) {
        acc -= 1; done[i] = true; i++;
        if (i >= N * N) { i = 0; passes++; done.fill(false); note.textContent = 'Картина обійшла всі пікселі — і починає знову. Так вона робить постійно.'; }
      }
      paint(); say();
      requestAnimationFrame(step);
    }
    box.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { speed = +b.dataset.s; note.textContent = ''; if (speed) { done.fill(false); i = 0; } });
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) speed = 0;
    requestAnimationFrame(step);
  });
})();
