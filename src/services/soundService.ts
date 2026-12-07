// Web Audio API Synthesizer & Notification Service
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockAudioContext() {
  try {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {}
}

// Unlock Web Audio API on first user touch/click anywhere on document
if (typeof window !== 'undefined') {
  window.addEventListener('click', unlockAudioContext, { passive: true, once: true });
  window.addEventListener('touchstart', unlockAudioContext, { passive: true, once: true });
}

export function playAlarmSound(tone: 'chime' | 'bell' | 'radar' | 'digital' = 'chime', volume: number = 0.8) {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(Math.min(Math.max(volume, 0.1), 1.0), now);
    masterGain.connect(ctx.destination);

    if (tone === 'chime') {
      // Pleasant harmonic ascending chime (C5 -> E5 -> G5 -> C6)
      const freqs = [523.25, 659.25, 783.99, 1046.50];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);

        noteGain.gain.setValueAtTime(0, now + idx * 0.12);
        noteGain.gain.linearRampToValueAtTime(0.4, now + idx * 0.12 + 0.03);
        noteGain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.9);

        osc.connect(noteGain);
        noteGain.connect(masterGain);

        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.95);
      });
    } else if (tone === 'bell') {
      // College / School Bell with rich harmonics
      const baseFreq = 440; // A4
      const harmonics = [1, 2.01, 3.02, 4.2];
      harmonics.forEach((mult, i) => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(baseFreq * mult, now);

        const amp = 0.5 / (i + 1);
        noteGain.gain.setValueAtTime(amp, now);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);

        osc.connect(noteGain);
        noteGain.connect(masterGain);

        osc.start(now);
        osc.stop(now + 2.3);
      });
    } else if (tone === 'radar') {
      // Dual high-tech ping
      [0, 0.35].forEach((offset) => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now + offset);
        osc.frequency.exponentialRampToValueAtTime(1760, now + offset + 0.18);

        noteGain.gain.setValueAtTime(0.5, now + offset);
        noteGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.28);

        osc.connect(noteGain);
        noteGain.connect(masterGain);

        osc.start(now + offset);
        osc.stop(now + offset + 0.3);
      });
    } else {
      // Digital alarm pattern (Beep - Beep - Beep)
      [0, 0.15, 0.30, 0.45].forEach((offset) => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(987.77, now + offset); // B5

        noteGain.gain.setValueAtTime(0.25, now + offset);
        noteGain.gain.setValueAtTime(0.25, now + offset + 0.08);
        noteGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.10);

        osc.connect(noteGain);
        noteGain.connect(masterGain);

        osc.start(now + offset);
        osc.stop(now + offset + 0.11);
      });
    }
  } catch (err) {
    console.error('AudioContext playback error, attempting Audio element fallback:', err);
    try {
      const audio = new Audio('/beep.wav');
      audio.volume = Math.min(Math.max(volume, 0.1), 1.0);
      audio.play().catch(() => {});
    } catch {}
  }
}

export function triggerHaptic(type: 'short' | 'medium' | 'alarm' | 'success' = 'short') {
  // For completion haptics, respect the per-feature setting
  if (type === 'success') {
    try {
      const raw = localStorage.getItem('klas_alarm_settings');
      if (raw) {
        const s = JSON.parse(raw) as { hapticOnCompletion?: boolean };
        if (s.hapticOnCompletion === false) return;
      }
    } catch {}
  }

  if ('vibrate' in navigator) {
    try {
      if (type === 'short') {
        navigator.vibrate(80);
      } else if (type === 'medium') {
        navigator.vibrate([100, 50, 100]);
      } else if (type === 'success') {
        navigator.vibrate([50, 40, 60]);
      } else {
        navigator.vibrate([250, 100, 250, 100, 400]);
      }
    } catch (e) {
      console.warn('Vibration API not allowed or supported', e);
    }
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) {
    return false;
  }
  if (Notification.permission === 'granted') {
    return true;
  }
  const res = await Notification.requestPermission();
  return res === 'granted';
}

export function sendLocalNotification(title: string, body: string) {
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: '/favicon.svg',
        badge: '/favicon.svg',
      });
    } catch {
      // On some mobile browsers service worker is preferred
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.ready.then(reg => {
          reg.showNotification(title, { body, icon: '/favicon.svg' });
        });
      }
    }
  }
}

export function sendAttendanceActionNotification(
  subjectName: string,
  courseCode: string,
  subjectId: string,
  classId?: string
) {
  if (typeof window === 'undefined') return;

  const title = `Class Check-in: ${courseCode}`;
  const body = `Did you attend ${subjectName}? Mark directly without opening the app:`;

  const options: NotificationOptions & { actions?: Array<{ action: string; title: string }> } = {
    body,
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    tag: `att-${subjectId}-${Date.now()}`,
    data: {
      subjectId,
      courseCode,
      classId,
      date: new Date().toISOString().slice(0, 10),
    },
    // Notification action buttons for quick logging
    actions: [
      { action: 'present', title: 'Present' },
      { action: 'absent', title: 'Absent' },
    ],
  };

  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.ready.then((reg) => {
      reg.showNotification(title, options);
    });
  } else if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, options);
    } catch {
      // Fallback without actions if browser does not support actions on window.Notification
      sendLocalNotification(title, `${body} (Tap to open EduTrack)`);
    }
  }
}
