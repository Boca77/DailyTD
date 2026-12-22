import { useCallback, useEffect, useState } from 'react';
import { dayAfter, isWeek, weekKey, type Daily } from '../game/daily';
import { invitedTo, inviteLink, join, leave, look, membership, sendRun } from '../friends/friends';
import { CODE, NAME_MAX, type BoardView, type Entry } from '../friends/shape';
import { Sheet } from './Sheet';

const rank = (list: Record<string, Entry> | undefined) => Object.entries(list ?? {}).sort((a, b) => b[1].score - a[1].score);
/** Days won over the last week, today left out because it is not over. */
function crowns(v: BoardView, today: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [day, list] of Object.entries(v.days)) if (!isWeek(day)) { const r = rank(list); if (day < today && r.length > 1) out[r[0][0]] = (out[r[0][0]] ?? 0) + 1; }
  return out;
}

function Table({ view, day, today, me, most = 99 }: { view: BoardView; day: string; today: string; me: string; most?: number }) {
  const list = rank(view.days[day]), crown = crowns(view, today), waiting = view.members.filter((m) => !view.days[day]?.[m.id]);
  const shown = list.map(([id, e], i) => ({ id, e, i })).filter(({ id, i }) => i < most || id === me);
  return (
    <ol className="board">
      {shown.map(({ id, e, i }) => (
        <li key={id} className={id === me ? 'me' : ''}>
          <span className="board-place">{i + 1}</span>
          <span className="board-name">{e.name}{crown[id] ? <i title="Days won in the last week"> ♛{crown[id]}</i> : null}</span>
          <span className="board-how">{e.won ? (e.heroic ? 'heroic' : `♥ ${e.hp}`) : `wave ${e.wave}`}</span>
          <span className="board-score">{e.score.toLocaleString()}</span>
        </li>
      ))}
      {most === 99 && waiting.map((m) => <li key={m.id} className="waiting"><span className="board-place">–</span><span className="board-name">{m.name}</span><span className="board-how">{day === today || isWeek(day) ? 'not yet' : 'missed it'}</span><span className="board-score" /></li>)}
      {!list.length && !waiting.length && <li className="waiting">Nobody yet</li>}
    </ol>
  );
}

/** The best few of the group, for the results of a day or a week. */
export function FriendsToday({ today, onOpen }: { today: string; onOpen: () => void }) {
  const [view, setView] = useState<BoardView | null>(null), [note, setNote] = useState(''), m = membership();
  useEffect(() => {
    if (!m) return;
    let live = true;
    // first send this siege, then look
    void sendRun().catch(() => null).then((v) => v ?? look(m.code)).then((v) => { if (live) setView(v); }, (e: Error) => { if (live) setNote(e.message); });
    return () => { live = false; };
  }, []); // eslint-disable-line
  if (!m) return <button className="text-button" onClick={onOpen}>Compare with friends</button>;
  return (
    <div className="results-friends">
      {view ? <Table view={view} day={today} today={today} me={m.me} most={3} /> : <div className="board-note">{note || 'Asking your friends…'}</div>}
      <button className="text-button" onClick={onOpen}>All friends</button>
    </div>
  );
}

export function Friends({ today, onClose }: { today: Daily; onClose: () => void }) {
  const invited = invitedTo();
  const [mine, setMine] = useState(membership), [view, setView] = useState<BoardView | null>(null);
  const [name, setName] = useState(mine?.name ?? ''), [code, setCode] = useState(invited ?? '');
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), [day, setDay] = useState(today.key), [copied, setCopied] = useState(false), [leaving, setLeaving] = useState(false);
  const yesterday = dayAfter(today.key, -1), week = weekKey(today.key);

  const run = useCallback(async (f: () => Promise<void>) => {
    setBusy(true); setNote('');
    try { await f(); } catch (e) { setNote((e as Error).message); } finally { setBusy(false); }
  }, []);
  useEffect(() => {
    if (mine) void run(async () => { setView(await look(mine.code)); setView((await sendRun()) ?? (await look(mine.code))); });
  }, [mine, run]);

  const enter = (to: string | null) => run(async () => {
    setView(await join(name, to));
    setMine(membership());
    // the invitation has done its work
    const u = new URL(window.location.href); u.searchParams.delete('group'); window.history.replaceState(null, '', u);
  });
  const invite = async () => {
    const text = `Join my group in Daily Keep: ${inviteLink(mine!.code)}`;
    try {
      if (navigator.share && /Mobi/i.test(navigator.userAgent)) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); }
    } catch { /* cancelled */ }
  };

  if (!mine) return (
    <Sheet title="Friends" onClose={onClose}>
      <p className="sheet-text">{invited ? 'You are invited to a group. ' : ''}Compare each day's best score, and the weekly challenge, with your friends. Your name and your scores of the last week are stored online and shown to everyone who has the group's code.</p>
      <form className="form" onSubmit={(e) => { e.preventDefault(); if (name.trim() && CODE.test(code)) void enter(code); }}>
        <label>Your name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} autoComplete="nickname" /></label>
        <label>Group code<input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="from a friend" autoCapitalize="characters" autoComplete="off" spellCheck={false} /></label>
        <button className="action small" type="submit" disabled={busy || !name.trim() || !CODE.test(code)}>Join the group</button>
        {!invited && <>
          <div className="form-or">or</div>
          <button className="action small ghost" type="button" disabled={busy || !name.trim()} onClick={() => void enter(null)}>Start a new group</button>
        </>}
      </form>
      <div className="board-note" role="status">{note || (busy ? 'One moment…' : '')}</div>
    </Sheet>
  );
  return (
    <Sheet title="Friends" onClose={onClose}>
      {invited && invited !== mine.code && <p className="sheet-text">This invitation is for another group. Leave yours first to join it.</p>}
      <div className="tabs">
        <button aria-pressed={day === today.key} onClick={() => setDay(today.key)}>Today</button>
        <button aria-pressed={day === yesterday} onClick={() => setDay(yesterday)}>Yesterday</button>
        <button aria-pressed={day === week} onClick={() => setDay(week)}>Challenge</button>
      </div>
      {view && <Table view={view} day={day} today={today.key} me={mine.me} />}
      <div className="board-note" role="status">{note || (busy && !view ? 'One moment…' : view && Object.keys(crowns(view, today.key)).length ? '♛ days won in the last week' : '')}</div>
      <div className="group-code">Group code <b>{mine.code}</b></div>
      <div className="scroll-actions">
        <button className="action small" onClick={invite}>{copied ? 'Link copied!' : 'Invite a friend'}</button>
        <button className="text-button" disabled={busy} onClick={() => { if (!leaving) { setLeaving(true); return; } void run(async () => { await leave(); setView(null); setMine(null); setLeaving(false); }); }}>
          {leaving ? 'Tap again to leave. Your scores go too' : 'Leave the group'}
        </button>
      </div>
    </Sheet>
  );
}
