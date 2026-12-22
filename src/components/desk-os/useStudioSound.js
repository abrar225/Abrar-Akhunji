import { useCallback, useEffect, useRef, useState } from 'react';
import { createStudioSound } from './sound';

const key = 'abrar.studio.sound';
// Vite emits content-hashed audio files. No service credentials or generation
// requests are needed on a visitor's device.
const tracks = import.meta.glob('./audio/*.mp3', { eager: true, import: 'default', query: '?url&no-inline' });
const welcome = tracks['./audio/welcome.mp3'];
const greeting =
  'Welcome to Abrar’s studio in Ahmedabad. Step inside the monitor to explore his work, or tap the record on the wall to hear Strick9.';
function initialVolume() {
  try {
    const value = localStorage.getItem(key);
    if (value !== null && Number(value) >= 0 && Number(value) <= 1) return Number(value);
  } catch {
    /* Optional preset */
  }
  return 0.55;
}
function controlCue(target) {
  if (target.dataset.cue) return target.dataset.cue;
  if (target.matches('.gg-dot-close')) return 'close';
  if (target.matches('.gg-dot-min')) return 'minimize';
  if (target.matches('.gg-dot-max')) return 'expand';
  if (target.matches('.gg-dock-item,.gg-desktop-icon,[role=option]')) return 'open';
  if (target.matches('.gg-menu-btn,[aria-haspopup]')) return 'pop';
  if (target.matches('[type=checkbox],[aria-pressed]')) return 'toggle';
  return 'click';
}
export default function useStudioSound() {
  const [sound] = useState(createStudioSound);
  const [volume, setVolume] = useState(initialVolume);
  const enabled = volume > 0;
  useEffect(() => {
    if (enabled) return sound.preload(tracks);
  }, [enabled, sound]);
  const [caption, setCaption] = useState('');
  const recording = useRef(null);
  const level = useRef(volume);
  const utterance = useRef(null),
    timer = useRef(null),
    previous = useRef(volume || 0.55);
  function cancel() {
    clearTimeout(timer.current);
    const player = recording.current;
    if (player) {
      recording.current = null;
      player.onended = player.onerror = null;
      player.pause();
    }
    if (utterance.current) {
      utterance.current.onend = utterance.current.onerror = null;
      window.speechSynthesis?.cancel();
      utterance.current = null;
    }
  }
  function quiet() {
    cancel();
    setCaption('');
  }
  function change(value) {
    level.current = value;
    if (value > 0) previous.current = value;
    setVolume(value);
    sound.volume(value);
    if (!value) quiet();
    if (recording.current) recording.current.volume = value;
    if (utterance.current) utterance.current.volume = value;
    try {
      localStorage.setItem(key, String(value));
    } catch {
      /* Session only */
    }
  }
  function toggle() {
    const next = volume ? 0 : previous.current;
    change(next);
    if (next) sound.play('toggle', 0, next);
  }
  function finished() {
    utterance.current = null;
    recording.current = null;
    clearTimeout(timer.current);
    timer.current = setTimeout(quiet, 1000);
  }
  function speechFallback() {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    const voice = new SpeechSynthesisUtterance(greeting.replace('Strick9', 'Strick Nine'));
    const english = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.startsWith('en'));
    voice.voice =
      english.find((v) => v.lang === 'en-IN') ||
      english.find((v) => v.default) ||
      english.find((v) => ['Samantha', 'Daniel', 'Karen'].some((n) => v.name.startsWith(n))) ||
      null;
    voice.lang = voice.voice?.lang || 'en-IN';
    voice.rate = 0.96;
    voice.volume = level.current;
    voice.onend = finished;
    voice.onerror = () => {
      utterance.current = null;
    };
    utterance.current = voice;
    speechSynthesis.speak(voice);
  }
  function speak() {
    if (caption) return quiet();
    if (!volume) change(previous.current);
    setCaption(greeting);
    timer.current = setTimeout(quiet, 16000);
    if (!welcome) return speechFallback();
    const player = new Audio(welcome);
    recording.current = player;
    player.volume = level.current;
    player.onended = finished;
    const fallback = () => {
      // An aborted play() can reject after a mute, a route change or a replay.
      if (recording.current !== player) return;
      recording.current = null;
      player.onerror = player.onended = null;
      player.pause();
      speechFallback();
    };
    player.onerror = fallback;
    player.play().catch(fallback);
  }
  useEffect(() => {
    const silence = () => {
      if (document.hidden) {
        cancel();
        setCaption('');
        sound.volume(0);
      }
    };
    document.addEventListener('visibilitychange', silence);
    return () => {
      document.removeEventListener('visibilitychange', silence);
      cancel();
      sound.dispose();
    };
  }, [sound]);
  const play = useCallback((kind, pan = 0) => sound.play(kind, pan, volume), [sound, volume]);
  return {
    volume,
    change,
    toggle,
    caption,
    speak,
    quiet,
    play,
    events: {
      onClickCapture(event) {
        const el = event.target.closest('button,a,input[type=checkbox],select');
        if (!el || el.disabled || el.dataset.cue === 'none') return;
        const pan = event.detail ? (event.clientX / innerWidth - 0.5) * 0.92 : 0;
        play(controlCue(el), pan);
      },
      onKeyDownCapture(event) {
        if (
          !event.repeat &&
          event.target.matches('input,textarea') &&
          (event.key.length === 1 || event.key === 'Backspace' || event.key === 'Enter')
        )
          play('key');
        if (event.key === 'Escape') {
          if (caption) quiet();
          if (event.target.closest('dialog, .gg-popover, .gg-spotlight')) play('close');
        }
      },
    },
  };
}
