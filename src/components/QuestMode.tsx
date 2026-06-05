import { useState } from "react";
import {
  Curriculum, Quest, Milestone, ExerciseMeta, exerciseStyleLabel, isPlay, isExercise,
} from "../model/curriculum";
import { TabSong } from "../model/tabsong";
import { useStore, activeConfig, instrumentStrings, instrumentName, instrumentShort, styleName, PLAYER_COUNT } from "../state/store";

export type PracticeLaunch = { song: TabSong; milestone: Milestone; isExercise: boolean };

export function QuestMode({ curriculum, onPractice }: { curriculum: Curriculum; onPractice: (l: PracticeLaunch) => void }) {
  const [page, setPage] = useState(0);
  const quests = curriculum.quests;

  const short = (q: Quest) => (q.id === "rrtd" ? "Rocky Road" : q.title);

  return (
    <div className="mode-body" style={{ display: "flex", flexDirection: "column" }}>
      <div className="control-bar" style={{ justifyContent: "center" }}>
        <div className="seg">
          <button className={page === 0 ? "active" : ""} onClick={() => setPage(0)}>Overview</button>
          {quests.map((q, i) => (
            <button key={q.id} className={page === i + 1 ? "active" : ""} onClick={() => setPage(i + 1)}>{short(q)}</button>
          ))}
          <button className={page === quests.length + 1 ? "active" : ""} onClick={() => setPage(quests.length + 1)}>Practice</button>
        </div>
      </div>
      <div style={{ flex: 1, overflow: "auto", padding: 14 }}>
        {page === 0 && <Overview curriculum={curriculum} />}
        {page >= 1 && page <= quests.length && <QuestPage quest={quests[page - 1]} curriculum={curriculum} onPractice={onPractice} />}
        {page === quests.length + 1 && <PracticeLib curriculum={curriculum} onPractice={onPractice} />}
      </div>
    </div>
  );
}

function xpOf(ms: Milestone[], done: (id: string) => boolean): number {
  return ms.filter((m) => done(m.id)).reduce((a, m) => a + m.xp, 0);
}
function badgesOf(ms: Milestone[], done: (id: string) => boolean): number {
  return ms.filter((m) => done(m.id)).length;
}

function Overview({ curriculum }: { curriculum: Curriculum }) {
  const cfg = useStore(activeConfig);
  const isDone = useStore((s) => s.isDone);
  const names = useStore((s) => s.names);
  const active = useStore((s) => s.activePlayer);
  const setActivePlayer = useStore((s) => s.setActivePlayer);
  const setName = useStore((s) => s.setName);
  const setInstrument = useStore((s) => s.setInstrument);
  const setStyle = useStore((s) => s.setStyle);
  const resetCurrentPlayer = useStore((s) => s.resetCurrentPlayer);
  const [confirmReset, setConfirmReset] = useState(false);

  const allMs = curriculum.quests.flatMap((q) => curriculum.resolvedStages(q, cfg.style).flatMap((st) => st.milestones));
  const xp = xpOf(allMs, isDone), badges = badgesOf(allMs, isDone);
  const earned = allMs.filter((m) => isDone(m.id));

  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="card gap12">
        <div className="seg">
          {Array.from({ length: PLAYER_COUNT }, (_, i) => (
            <button key={i} className={active === i ? "active" : ""} onClick={() => setActivePlayer(i)}>{names[i]}</button>
          ))}
        </div>
        <span className="muted">✎</span>
        <input type="text" value={names[active]} onChange={(e) => setName(active, e.target.value)} style={{ width: 140 }} />
        <span className="spacer" />
        <button className="btn small danger" onClick={() => setConfirmReset(true)}>🗑 Reset</button>
      </div>

      <div className="card col" style={{ gap: 10 }}>
        <div className="gap12">
          <span className="label" style={{ width: 100 }}>🪕 Instrument</span>
          <div className="seg">
            {(["banjo5", "tenor4"] as const).map((i) => (
              <button key={i} className={cfg.instrument === i ? "active" : ""} onClick={() => setInstrument(i)}>{instrumentName(i)}</button>
            ))}
          </div>
        </div>
        <div className="gap12">
          <span className="label" style={{ width: 100 }}>✋ Style</span>
          <div className="seg">
            {(["clawhammer", "pick"] as const).map((st) => (
              <button key={st} className={cfg.style === st ? "active" : ""} onClick={() => setStyle(st)}>{styleName(st)}</button>
            ))}
          </div>
        </div>
        <p className="muted tiny">
          {cfg.style === "clawhammer"
            ? "Clawhammer: melody drills use the strike + thumb drone; backup drills are drones & brushes."
            : "Pick / strum: melody drills use flatpicking; backup drills are chord shapes & strums."}
        </p>
      </div>

      <div className="statgrid">
        <div className="stat">⚡ <span className="v">{1 + Math.floor(xp / 100)}</span> <span className="muted tiny">Level</span></div>
        <div className="stat">⭐ <span className="v">{xp}</span> <span className="muted tiny">XP</span></div>
        <div className="stat">🏵 <span className="v">{badges}/{allMs.length}</span> <span className="muted tiny">Badges</span></div>
      </div>

      {earned.length === 0 ? (
        <p className="muted tiny">No badges yet — clear a quest step to earn one.</p>
      ) : (
        <>
          <div className="label" style={{ color: "var(--accent)" }}>Badges</div>
          <div className="badge-grid">
            {earned.map((m) => (
              <div key={m.id} className="b">
                <div className="ring">✓</div>
                <span className="muted" style={{ fontSize: 7, textAlign: "center" }}>{m.title}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {confirmReset && (
        <div className="scrim" onClick={() => setConfirmReset(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 360 }}>
            <h3>Reset {names[active]}'s progress?</h3>
            <p className="muted">This clears all badges and XP for {names[active]}. Other players are unaffected.</p>
            <div className="gap8" style={{ justifyContent: "flex-end" }}>
              <button className="btn small" onClick={() => setConfirmReset(false)}>Cancel</button>
              <button className="btn small danger" onClick={() => { resetCurrentPlayer(); setConfirmReset(false); }}>Reset</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function QuestPage({ quest, curriculum, onPractice }: { quest: Quest; curriculum: Curriculum; onPractice: (l: PracticeLaunch) => void }) {
  const cfg = useStore(activeConfig);
  const isDone = useStore((s) => s.isDone);
  const strings = instrumentStrings(cfg.instrument);
  const stages = curriculum.resolvedStages(quest, cfg.style);
  const flat = stages.flatMap((s) => s.milestones);
  const unlocked = (m: Milestone) => {
    const i = flat.findIndex((x) => x.id === m.id);
    return i === 0 || (i > 0 && isDone(flat[i - 1].id));
  };
  const xp = xpOf(flat, isDone), badges = badgesOf(flat, isDone);

  const quickAction = (m: Milestone): (() => void) | null => {
    if (!(isPlay(m) || isExercise(m)) || !m.arrangement) return null;
    const song = isExercise(m) ? curriculum.variant(m.arrangement, strings) : curriculum.resolvePlay(m.arrangement, strings);
    if (!song) return null;
    return () => onPractice({ song, milestone: m, isExercise: isExercise(m) });
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="card col" style={{ gap: 6 }}>
        <div className="gap8" style={{ justifyContent: "space-between" }}>
          <h2>{quest.title}</h2>
          <span className="muted tiny">⚙ {instrumentShort(cfg.instrument)} · {styleName(cfg.style)}</span>
        </div>
        <p className="muted tiny">{quest.intro}</p>
        <div className="progress"><div style={{ width: `${(badges / Math.max(1, flat.length)) * 100}%` }} /></div>
        <div className="gap12 tiny">
          <b style={{ color: "var(--yellow)" }}>⭐ {xp} XP</b>
          <b style={{ color: "var(--accent)" }}>🏵 {badges}/{flat.length} badges</b>
        </div>
      </div>
      {stages.map((st, i) => (
        <div key={i} className="outline">
          <div className="gap8" style={{ marginBottom: 4 }}>
            <b className="tiny" style={{ color: "var(--accent)" }}>◆ {st.title}</b>
            <span className="spacer" />
            <span className="muted tiny">{st.milestones.filter((m) => isDone(m.id)).length}/{st.milestones.length}</span>
          </div>
          {st.milestones.map((m, idx) => (
            <MilestoneRow key={m.id} m={m} done={isDone(m.id)} open={unlocked(m)} quick={quickAction(m)}
              onTap={() => unlocked(m) && (window as any)._openMilestone?.(m)} />
          ))}
        </div>
      ))}
      <MilestoneSheetHost curriculum={curriculum} onPractice={onPractice} />
    </div>
  );
}

export function MilestoneRow({ m, done, open, quick, onTap }: {
  m: Milestone; done: boolean; open: boolean; quick: (() => void) | null; onTap: () => void;
}) {
  return (
    <div className={`milestone ${open ? "" : "locked"}`}>
      <button className="dot-btn" style={{ border: 0, background: "transparent", cursor: open ? "pointer" : "default", display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0, padding: 0 }} onClick={() => open && onTap()} disabled={!open}>
        <span className={`dot ${done ? "done" : open ? "open" : "locked"}`}>{done ? "✓" : open ? "◆" : "🔒"}</span>
        <span className="meta" style={{ textAlign: "left" }}>
          <span className="t">{m.title}</span>
          <span className="s">{m.subtitle}</span>
        </span>
      </button>
      {m.xp > 0 && <span className="xp">+{m.xp}</span>}
      {open && quick && (
        <button className="iconbtn" title={isExercise(m) ? "Practice" : "Play-along"} onClick={quick}>
          {isExercise(m) ? "🔁" : "▶"}
        </button>
      )}
    </div>
  );
}

// A tiny event-bus-free way to open the milestone sheet from a row.
function MilestoneSheetHost({ curriculum, onPractice }: { curriculum: Curriculum; onPractice: (l: PracticeLaunch) => void }) {
  const [sel, setSel] = useState<Milestone | null>(null);
  (window as any)._openMilestone = setSel;
  if (!sel) return null;
  return <MilestoneSheet milestone={sel} curriculum={curriculum} onClose={() => setSel(null)} onPractice={onPractice} />;
}

function MilestoneSheet({ milestone, curriculum, onClose, onPractice }: {
  milestone: Milestone; curriculum: Curriculum; onClose: () => void; onPractice: (l: PracticeLaunch) => void;
}) {
  const cfg = useStore(activeConfig);
  const isDone = useStore((s) => s.isDone);
  const setDone = useStore((s) => s.setDone);
  const strings = instrumentStrings(cfg.instrument);
  const target: TabSong | undefined = milestone.arrangement
    ? isExercise(milestone) ? curriculum.variant(milestone.arrangement, strings) : curriculum.resolvePlay(milestone.arrangement, strings)
    : undefined;
  const done = isDone(milestone.id);

  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet col" onClick={(e) => e.stopPropagation()} style={{ gap: 14 }}>
        <div className="gap12">
          <span style={{ fontSize: 26 }}>{isExercise(milestone) ? "🔁" : isPlay(milestone) ? "▶" : "📘"}</span>
          <div className="col" style={{ gap: 1, flex: 1 }}>
            <h2>{milestone.title}</h2>
            <span className="muted">{milestone.subtitle}</span>
          </div>
          {milestone.xp > 0 && <b style={{ color: "var(--yellow)" }}>+{milestone.xp} XP</b>}
        </div>
        {milestone.body && <p>{milestone.body}</p>}
        {(isPlay(milestone) || isExercise(milestone)) && (
          <>
            <hr style={{ border: "none", borderTop: "1px solid var(--border)", width: "100%" }} />
            <span className="muted tiny">⚙ {instrumentName(cfg.instrument)} · {styleName(cfg.style)} (change in Overview)</span>
            {target ? (
              <>
                <span className="muted tiny">{target.title} — {target.subtitle ?? ""} · {target.tuning.name}</span>
                <button className="btn primary" onClick={() => { onPractice({ song: target, milestone, isExercise: isExercise(milestone) }); onClose(); }}>
                  {isExercise(milestone) ? "🔁 Practice (loops)" : "▶ Play-along"}
                </button>
              </>
            ) : <span className="tiny" style={{ color: "var(--red)" }}>Not available for this instrument.</span>}
          </>
        )}
        <hr style={{ border: "none", borderTop: "1px solid var(--border)", width: "100%" }} />
        <div className="gap8">
          <button className="btn small" onClick={() => { setDone(milestone.id, !done); if (!done) onClose(); }}>
            {done ? "↩ Mark not done" : "✓ Mark complete"}
          </button>
          <span className="spacer" />
          <button className="btn small" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

function PracticeLib({ curriculum, onPractice }: { curriculum: Curriculum; onPractice: (l: PracticeLaunch) => void }) {
  const cfg = useStore(activeConfig);
  const strings = instrumentStrings(cfg.instrument);
  const tagOrder = ["Fretting", "Scales", "Clawhammer", "Picking", "Chords", "Strumming", "Techniques", "Rhythm"];
  const asMilestone = (e: ExerciseMeta): Milestone => ({
    id: `m_${e.key}`, title: e.title, subtitle: exerciseStyleLabel(e), badge: e.badge, xp: 0,
    type: "exercise", arrangement: e.arrangement, body: e.body,
  });
  const quick = (e: ExerciseMeta): (() => void) | null => {
    const s = curriculum.variant(e.arrangement, strings);
    if (!s) return null;
    return () => onPractice({ song: s, milestone: asMilestone(e), isExercise: true });
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <h2>Practice</h2>
      <p className="muted tiny">Every mechanic as a looping drill — tap ▶ to loop it on your {instrumentShort(cfg.instrument)}, or tap the name for instructions.</p>
      {tagOrder.map((tag) => {
        const items = curriculum.exercises.filter((e) => e.tags.includes(tag));
        if (items.length === 0) return null;
        return (
          <div key={tag} className="outline">
            <b className="tiny" style={{ color: "var(--accent)" }}>{tag}</b>
            {items.map((e) => (
              <MilestoneRow key={e.key} m={asMilestone(e)} done={false} open={true} quick={quick(e)}
                onTap={() => (window as any)._openMilestone?.(asMilestone(e))} />
            ))}
          </div>
        );
      })}
      <MilestoneSheetHost curriculum={curriculum} onPractice={onPractice} />
    </div>
  );
}
