import { useCallback, useEffect, useRef, useState } from "react";
import { useWindowDimensions } from "react-native";
import * as Orientation from "expo-screen-orientation";

export function useFullscreen(hasVideo: boolean) {
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const [requested, setRequested] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [orientationError, setOrientationError] = useState("");
  const queue = useRef(Promise.resolve());
  const applyOrientation = useCallback((enter: boolean) => {
    setOrientationError("");
    queue.current = queue.current
      .then(async () => {
        if (enter)
          await Orientation.lockAsync(Orientation.OrientationLock.LANDSCAPE);
        else await Orientation.unlockAsync();
      })
      .catch(() =>
        setOrientationError(
          "Rotate your device to landscape. Automatic orientation could not be changed.",
        ),
      );
  }, []);
  useEffect(() => {
    if (!landscape) setDismissed(false);
  }, [landscape]);
  useEffect(() => {
    if (!hasVideo) {
      setRequested(false);
      setDismissed(false);
      applyOrientation(false);
    }
  }, [hasVideo, applyOrientation]);
  useEffect(
    () => () => {
      void queue.current.then(() => Orientation.unlockAsync()).catch(() => {});
    },
    [],
  );
  const enter = useCallback(() => {
    setRequested(true);
    setDismissed(false);
    applyOrientation(true);
  }, [applyOrientation]);
  const exit = useCallback(() => {
    setRequested(false);
    setDismissed(true);
    applyOrientation(false);
  }, [applyOrientation]);
  return {
    fullscreen: hasVideo && (requested || (landscape && !dismissed)),
    enter,
    exit,
    orientationError,
  };
}
