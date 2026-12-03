import { describe, expect, it, vi } from 'vitest';
import { CHECK_INTERVAL, MIN_GAP, watchForUpdates } from './updates';

function setup(opts: { online?: boolean; visible?: boolean } = {}) {
  let clock = 1_000_000;
  let onVisible = () => {};
  let tick = () => {};
  const reg = { update: vi.fn(() => Promise.resolve()), installing: null as ServiceWorker | null };
  watchForUpdates(reg as unknown as ServiceWorkerRegistration, {
    now: () => clock,
    online: () => opts.online ?? true,
    visible: () => opts.visible ?? true,
    onVisible: (fn) => (onVisible = fn),
    every: (fn, ms) => {
      expect(ms).toBe(CHECK_INTERVAL);
      tick = fn;
    },
  });
  return {
    reg,
    advance: (ms: number) => (clock += ms),
    backToScreen: () => onVisible(),
    hourly: () => tick(),
  };
}

describe('watchForUpdates', () => {
  it('confere quando o app volta para a tela, mas não mais que a cada 5 minutos', () => {
    const s = setup();
    s.backToScreen();
    expect(s.reg.update).not.toHaveBeenCalled(); // acabou de registrar
    s.advance(MIN_GAP);
    s.backToScreen();
    expect(s.reg.update).toHaveBeenCalledTimes(1);
    s.advance(60_000);
    s.backToScreen();
    expect(s.reg.update).toHaveBeenCalledTimes(1);
    s.advance(MIN_GAP);
    s.backToScreen();
    expect(s.reg.update).toHaveBeenCalledTimes(2);
  });

  it('confere a cada hora com o app aberto', () => {
    const s = setup();
    s.advance(CHECK_INTERVAL);
    s.hourly();
    expect(s.reg.update).toHaveBeenCalledTimes(1);
  });

  it('não confere sem internet, com o app escondido ou com uma versão já baixando', () => {
    const offline = setup({ online: false });
    offline.advance(CHECK_INTERVAL);
    offline.backToScreen();
    expect(offline.reg.update).not.toHaveBeenCalled();

    const hidden = setup({ visible: false });
    hidden.advance(CHECK_INTERVAL);
    hidden.hourly();
    expect(hidden.reg.update).not.toHaveBeenCalled();

    const busy = setup();
    busy.reg.installing = {} as ServiceWorker;
    busy.advance(CHECK_INTERVAL);
    busy.backToScreen();
    expect(busy.reg.update).not.toHaveBeenCalled();
  });

  it('erro de rede na conferência não quebra nada', async () => {
    const s = setup();
    s.reg.update.mockRejectedValueOnce(new Error('offline'));
    s.advance(MIN_GAP);
    expect(() => s.backToScreen()).not.toThrow();
    await Promise.resolve();
  });
});
