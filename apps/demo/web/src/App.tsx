import { useEffect, useRef, useState } from 'react';
import { LiveSocketBase, useLiveSocket } from '@sim/ui';

// The real apps, reused as-is.
import { App as CsmsApp } from '../../../csms/web/src/App.tsx';
import { App as ChargerApp } from '../../../charger/web/src/App.tsx';
import { App as RogueApp } from '../../../rogue/web/src/App.tsx';
import type { CsmsState } from '../../../csms/server/types.ts';
import type { ChargerState } from '../../../charger/server/types.ts';
import type { RogueAction, RogueState } from '../../../rogue/server/types.ts';

type View = 'csms' | 'charger' | 'rogue';
const VIEWS: { id: View; label: string; icon: string; key: string }[] = [
  { id: 'csms', label: 'CSMS', icon: '🛰', key: '1' },
  { id: 'charger', label: 'Charger', icon: '⚡', key: '2' },
  { id: 'rogue', label: 'Rogue', icon: '☠️', key: '3' },
];

const viewFromHash = (): View => {
  const h = location.hash.replace('#', '') as View;
  return VIEWS.some((v) => v.id === h) ? h : 'csms';
};

// ======================================================================== app

export function App() {
  const [view, setView] = useState<View>(viewFromHash);
  const go = (v: View) => {
    setView(v);
    history.replaceState(null, '', v === 'csms' ? location.pathname : `#${v}`);
    window.scrollTo({ top: 0 });
  };

  // ---- one live socket per backend, kept open for the tab dots and the arm chip
  const csms = useLiveSocket<CsmsState>(undefined, { base: '/csms' });
  const charger = useLiveSocket<ChargerState>(undefined, { base: '/charger' });
  const rogue = useLiveSocket<RogueState>(undefined, { base: '/rogue' });

  const rogueAct = (a: RogueAction) => rogue.send(a);

  // ---- keyboard: 1-3 switch views, A arms / disarms the rogue node
  const rogueRef = useRef(rogue);
  rogueRef.current = rogue;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
      const v = VIEWS.find((x) => x.key === e.key);
      if (v) return go(v.id);
      if (e.key.toLowerCase() === 'a' && rogueRef.current.state) {
        rogueRef.current.send({ type: 'arm', on: !rogueRef.current.state.armed });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- re-render every second for the clock
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const live = {
    csms: csms.connected && !!csms.state,
    charger: charger.connected && !!charger.state,
    rogue: rogue.connected && !!rogue.state,
  };
  const armed = !!rogue.state?.armed;

  return (
    <div className={`demo ${armed ? 'is-armed' : ''}`}>
      <nav className="demo-nav">
        <div className="demo-brand">
          <div className="demo-logo">⚡</div>
          <div>
            OCPP Live Demo
            <small>CSMS · charger · rogue node</small>
          </div>
        </div>
        <div className="demo-tabs" role="tablist">
          {VIEWS.map((v) => {
            const isLive = live[v.id];
            return (
              <button key={v.id} role="tab" aria-selected={view === v.id} className={`demo-tab ${view === v.id ? 'on' : ''} tab-${v.id}`} onClick={() => go(v.id)}>
                <span className="tab-icon">{v.icon}</span>
                {v.label}
                <i className={`tab-dot ${isLive ? 'live' : ''}`} />
                <kbd>{v.key}</kbd>
              </button>
            );
          })}
        </div>
        <div className="spacer" />
        {rogue.state && (
          <button className={`arm-chip ${armed ? 'armed' : ''}`} onClick={() => rogueAct({ type: 'arm', on: !armed })} title="Arm / disarm the rogue node (A)">
            {armed ? '☠ Rogue ARMED' : '☠ Rogue idle'}
            <kbd>A</kbd>
          </button>
        )}
        <span className="demo-clock mono">{new Date().toLocaleTimeString([], { hour12: false })}</span>
      </nav>

      <FullView key={view} view={view} />
    </div>
  );
}

/** One of the original apps, full size, inside the dashboard. */
function FullView({ view }: { view: View }) {
  const app = { csms: <CsmsApp />, charger: <ChargerApp />, rogue: <RogueApp /> }[view];
  return (
    <LiveSocketBase.Provider value={`/${view}`}>
      <div className={`scope-${view} is-page full-view`}>{app}</div>
    </LiveSocketBase.Provider>
  );
}
