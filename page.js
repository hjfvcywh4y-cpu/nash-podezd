'use strict';

const hero = document.querySelector('.hero');
const hall = hero.querySelector('.scenery img');
const down = document.querySelector('.down');
const scenes = [...document.querySelectorAll('.scene')];
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const reveals = [...document.querySelectorAll('[data-reveal]')];
const themes = document.querySelector('.themes');

down.hidden = false;
down.addEventListener('click', () => {
  document.querySelector('.memory').scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth' });
});

let pending = false;
let observer;
const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
function draw() {
  pending = false;
  if (motion.matches) return;
  const height = innerHeight;
  const bounds = hero.getBoundingClientRect();
  const offsets = scenes.map(scene => scene.getBoundingClientRect());
  if (bounds.bottom >= -50) {
    const t = clamp(-bounds.top/bounds.height,0,1);
    hall.style.transform = 'translate3d(0,' + (t*14) + '%,0) scale(' + (1+t*.055) + ')';
    hero.style.setProperty('--shade', (t*t*.92).toFixed(3));
  }
  offsets.forEach((rect,index) => {
    if (rect.bottom < -20 || rect.top > height+20) return;
    const t = clamp((height - rect.top*2 - rect.height)/(height+rect.height),-1,1);
    const maxShift = Math.min(42, rect.height*.033);
    scenes[index].style.setProperty('--parallax',(t*maxShift).toFixed(2)+'px');
  });
}
function requestDraw() {
  if (motion.matches || pending) return;
  pending = true;
  requestAnimationFrame(draw);
}
function initMotion() {
  if (observer) observer.disconnect();
  if (motion.matches) {
    hall.style.removeProperty('transform');
    hero.style.removeProperty('--shade');
    for (const scene of scenes) scene.style.removeProperty('--parallax');
    for (const text of reveals) text.classList.remove('awaiting');
    return;
  }
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(items => {
      for (const item of items) {
        if (!item.isIntersecting) continue;
        item.target.classList.add('revealed');
        item.target.classList.remove('awaiting');
        observer.unobserve(item.target);
      }
    }, {rootMargin:'0px 0px -6% 0px'});
    for (const text of reveals) {
      if (text.getBoundingClientRect().top < innerHeight || text.classList.contains('revealed')) continue;
      text.classList.add('awaiting');
      observer.observe(text);
    }
  }
  requestDraw();
}
document.addEventListener('focusin', e => e.target.closest('[data-reveal]')?.classList.remove('awaiting'));
window.addEventListener('beforeprint',()=>reveals.forEach(el=>el.classList.remove('awaiting')));
window.addEventListener('scroll',requestDraw,{passive:true});
window.addEventListener('resize',requestDraw);
window.addEventListener('pageshow',requestDraw);
motion.addEventListener?.('change',initMotion);
if ('ResizeObserver' in window) new ResizeObserver(requestDraw).observe(themes);
initMotion();

// Негромкий оригинальный мотив. Аудиоконтекст создаётся только при первом нажатии.
function createSoundscape(Context) {
  const ctx = new Context();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const buffer = ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  let sample = 0;
  for(let i=0;i<samples.length;i++){
    sample = sample*.985 + ((Math.random()-.5)*.09);
    samples[i] = sample;
  }
  const breeze = ctx.createBufferSource();
  const air = ctx.createBiquadFilter();
  const airLevel = ctx.createGain();
  breeze.buffer = buffer;
  breeze.loop = true;
  air.type = 'lowpass';
  air.frequency.value = 960;
  airLevel.gain.value = .082;
  breeze.connect(air).connect(airLevel).connect(master);
  breeze.start();

  function note(hz,when,level,length) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(.00001,when);
    gain.gain.exponentialRampToValueAtTime(level,when+.043);
    gain.gain.exponentialRampToValueAtTime(.00001,when+length);
    gain.connect(master);
    for(const [factor,volume] of [[1,1],[2.001,.22],[3.002,.048]]) {
      const oscillator = ctx.createOscillator(), amp = ctx.createGain();
      oscillator.frequency.value = hz*factor;
      amp.gain.value = volume;
      oscillator.connect(amp).connect(gain);
      oscillator.start(when);
      oscillator.stop(when+length+.05);
    }
  }
  const chords=[[146.83,220,329.63,369.99],[110,220,277.18,329.63],[123.47,185,246.94,293.66],[98,196,293.66,369.99]];
  let next = ctx.currentTime+.06, step = 0, loop = null;
  function schedule() {
    while(next<ctx.currentTime+1) {
      if(next<ctx.currentTime-.3) next = ctx.currentTime+.03;
      const chord = chords[step%4];
      note(chord[0],next,.048,8.2);
      note(chord[1],next+.2,.03,6.6);
      note(chord[2],next+1.12,.038,5.1);
      note(chord[3],next+1.62,.026,4.7);
      if(step%3!==1)note(chord[2]*2,next+3.16,.009,3.8);
      step++;
      next += [5.4,5.4,5.4,6.8][(step-1)%4];
    }
  }
  let pause;
  return {
    async play() {
      clearTimeout(pause);
      await ctx.resume();
      master.gain.setTargetAtTime(.73,ctx.currentTime,.18);
      schedule();
      if(!loop) loop = setInterval(schedule,650);
    },
    stop() {
      clearInterval(loop);
      loop = null;
      master.gain.setTargetAtTime(0,ctx.currentTime,.044);
      clearTimeout(pause);
      pause = setTimeout(()=>ctx.suspend(),245);
    }
  };
}
const audio = document.querySelector('.audio');
const Context = window.AudioContext || window.webkitAudioContext;
if (Context) {
  audio.hidden = false;
  let playing = false, player;
  function label() {
    audio.setAttribute('aria-pressed',String(playing));
    audio.title = playing ? 'Выключить звук' : 'Включить звук';
    audio.querySelector('.audio-text').textContent = playing ? 'Звук включён' : 'Звук выключен';
  }
  audio.addEventListener('click',async()=>{
    try {
      player ??= createSoundscape(Context);
      if (playing) player.stop();
      else await player.play();
      playing = !playing;
      label();
    } catch {
      player?.stop();
      audio.hidden = true;
    }
  });
  const hush = () => {
    if (!playing) return;
    player.stop();
    playing = false;
    label();
  };
  window.addEventListener('pagehide',hush);
  document.addEventListener('visibilitychange',()=> { if(document.hidden) hush(); });
}
