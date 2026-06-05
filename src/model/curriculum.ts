// Port of Curriculum.swift — bundled learning content (arrangements + quest
// roadmap) and the resolve helpers that adapt to instrument/style.

import { TabSong } from "./tabsong";

export type PlayStyleKey = "clawhammer" | "pick";

export interface SkillSet {
  clawhammer: string[];
  pick: string[];
}

export interface Milestone {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  xp: number;
  type: string; // "lesson" | "play" | "exercise"
  arrangement?: string;
  body?: string;
}
export const isPlay = (m: Milestone) => m.type === "play";
export const isExercise = (m: Milestone) => m.type === "exercise";

export interface QuestStage {
  title: string;
  badge: string;
  kind?: string; // "skills" | "play" | undefined(=play)
  skills?: SkillSet;
  milestones?: Milestone[];
}

export interface Quest {
  id: string;
  title: string;
  badge: string;
  intro: string;
  stages: QuestStage[];
}

export interface ExerciseMeta {
  key: string;
  title: string;
  body: string;
  style: string; // clawhammer | pick | any
  section: string;
  song: string;
  tags: string[];
  badge: string;
  arrangement: string;
}
export function exerciseStyleLabel(e: ExerciseMeta): string {
  switch (e.style) {
    case "clawhammer": return "Clawhammer drill";
    case "pick": return "Pick / strum drill";
    default: return "Skill drill";
  }
}

export interface ResolvedStage {
  title: string;
  badge: string;
  milestones: Milestone[];
}

export class Curriculum {
  arrangements: TabSong[];
  quests: Quest[];
  exercises: ExerciseMeta[];

  constructor(data: { arrangements: TabSong[]; quests: Quest[]; exercises: ExerciseMeta[] }) {
    this.arrangements = data.arrangements;
    this.quests = data.quests;
    this.exercises = data.exercises;
  }

  arrangement(id: string): TabSong | undefined {
    return this.arrangements.find((a) => a.id === id);
  }
  exercise(key: string): ExerciseMeta | undefined {
    return this.exercises.find((e) => e.key === key);
  }

  resolve(songId: string, part: string, level: number, strings: number): TabSong | undefined {
    for (let lv = level; lv >= 1; lv--) {
      const a = this.arrangement(`${songId}-${part}-${lv}-${strings}`);
      if (a) return a;
    }
    return undefined;
  }

  variant(id: string, strings: number): TabSong | undefined {
    const parts = id.split("-");
    const last = parts[parts.length - 1];
    if (last !== "" && !Number.isNaN(Number(last))) parts[parts.length - 1] = String(strings);
    return this.arrangement(parts.join("-")) ?? this.arrangement(id);
  }

  resolvePlay(base: string, strings: number): TabSong | undefined {
    const p = base.split("-");
    if (p.length < 3 || Number.isNaN(Number(p[2]))) return this.variant(base, strings);
    return this.resolve(p[0], p[1], Number(p[2]), strings);
  }

  resolvedStages(quest: Quest, style: PlayStyleKey): ResolvedStage[] {
    return quest.stages.map((st) => {
      if (st.kind === "skills" && st.skills) {
        const keys = style === "clawhammer" ? st.skills.clawhammer : st.skills.pick;
        const ms = keys
          .map((k) => this.exercise(k))
          .filter((e): e is ExerciseMeta => !!e)
          .map<Milestone>((e) => ({
            id: `m_${e.key}`,
            title: e.title,
            subtitle: exerciseStyleLabel(e),
            badge: e.badge,
            xp: 15,
            type: "exercise",
            arrangement: e.arrangement,
            body: e.body,
          }));
        return { title: st.title, badge: st.badge, milestones: ms };
      }
      return { title: st.title, badge: st.badge, milestones: st.milestones ?? [] };
    });
  }
}

export async function loadCurriculum(): Promise<Curriculum | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}arrangements.json`);
    if (!res.ok) return null;
    const data = await res.json();
    return new Curriculum(data);
  } catch {
    return null;
  }
}
