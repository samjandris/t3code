import { useSyncExternalStore } from "react";
import {
  getVideoCompressionState,
  isVideoCompressing,
  subscribeVideoCompression,
} from "./composerVideo";

export function useIsVideoCompressing(ownerKey: string) {
  return useSyncExternalStore(subscribeVideoCompression, () => isVideoCompressing(ownerKey));
}

export function useVideoCompression() {
  return useSyncExternalStore(subscribeVideoCompression, getVideoCompressionState);
}
