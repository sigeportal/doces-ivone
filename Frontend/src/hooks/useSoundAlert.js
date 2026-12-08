import { useCallback, useRef, useState } from 'react';

export function useSoundAlert() {
  const [isMuted, setIsMuted] = useState(false);
  const audioContextRef = useRef(null);
  const intervalRef = useRef(null);
  const isPlayingLoopRef = useRef(false);

  // Inicializa o AudioContext com tratamento para restrição de autoplay
  const getAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        audioContextRef.current = new AudioCtx();
      }
    }
    if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
    return audioContextRef.current;
  }, []);

  // Toca um tom harmônico de campainha dupla de delivery
  const playTone = useCallback(() => {
    if (isMuted) return;

    try {
      const ctx = getAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;

      // Primeiro tom (Ding - 784 Hz / G5)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(783.99, now);

      gain1.gain.setValueAtTime(0.3, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      osc1.connect(gain1);
      gain1.connect(ctx.destination);

      osc1.start(now);
      osc1.stop(now + 0.4);

      // Segundo tom (Dong - 1046 Hz / C6)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1046.5, now + 0.15);

      gain2.gain.setValueAtTime(0.35, now + 0.15);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

      osc2.connect(gain2);
      gain2.connect(ctx.destination);

      osc2.start(now + 0.15);
      osc2.stop(now + 0.8);
    } catch (e) {
      console.warn('Não foi possível emitir sinal sonoro:', e);
    }
  }, [getAudioContext, isMuted]);

  // Inicia som contínuo (a cada 2.5s) para novos pedidos pendentes até confirmação
  const startAlarmLoop = useCallback(() => {
    if (isMuted || isPlayingLoopRef.current) return;

    isPlayingLoopRef.current = true;
    playTone();

    intervalRef.current = setInterval(() => {
      playTone();
    }, 2500);
  }, [isMuted, playTone]);

  // Interrompe o alarme contínuo
  const stopAlarmLoop = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    isPlayingLoopRef.current = false;
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (next) {
        stopAlarmLoop();
      }
      return next;
    });
  }, [stopAlarmLoop]);

  return {
    isMuted,
    toggleMute,
    playTone,
    startAlarmLoop,
    stopAlarmLoop,
  };
}
