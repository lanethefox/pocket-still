import { TabSong } from "./tabsong";

export interface LibrarySong {
  title: string;
  resource: string;
}

export const LIBRARY: LibrarySong[] = [
  { title: "Julie", resource: "Julie" },
  { title: "Rocky Road to Dublin", resource: "RockyRoad" },
  { title: "Cripple Creek", resource: "CrippleCreek" },
];

export async function loadLibrarySong(resource: string): Promise<TabSong | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}${resource}.tabsong`);
    if (!res.ok) return null;
    return (await res.json()) as TabSong;
  } catch {
    return null;
  }
}
