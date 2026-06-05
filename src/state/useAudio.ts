import { useSyncExternalStore } from "react";
import { audioEngine, AudioState } from "../audio/AudioEngine";

export function useAudio(): AudioState {
  return useSyncExternalStore(audioEngine.subscribe, audioEngine.getSnapshot, audioEngine.getSnapshot);
}
