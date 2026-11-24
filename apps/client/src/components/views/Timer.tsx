import { useCallback, useEffect } from "react";
import { useCurrentScramble } from "@/hooks/global/useGameStore";
import useStackmat from "@/hooks/room/useStackmat";
import { useSocketActions } from "@/hooks/room/useSocketActions";
import { Text } from "../retroui/Text";
import { useSettings } from "@/hooks/global/useGameStore";

function Timer() {
  const scramble = useCurrentScramble();
  const { inspectionTime } = useSettings();
  const { state, display, finalTime, handleHandsDown, handleHandsUp } =
    useStackmat(inspectionTime);
  const { submitSolve } = useSocketActions();

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.code == "Space" && !e.repeat) handleHandsDown();
    },
    [handleHandsDown],
  );

  const onKeyUp = useCallback(
    (e: KeyboardEvent) => {
      if (e.code == "Space" && !e.repeat) handleHandsUp();
    },
    [handleHandsUp],
  );

  const onMouseDown = useCallback(() => {
    handleHandsDown();
  }, [handleHandsDown]);

  const onMouseUp = useCallback(() => {
    handleHandsUp();
  }, [handleHandsUp]);

  const onTouchStart = useCallback(
    (e: TouchEvent) => {
      e.preventDefault();
      handleHandsDown();
    },
    [handleHandsDown],
  );

  const onTouchEnd = useCallback(
    (e: TouchEvent) => {
      e.preventDefault();
      handleHandsUp();
    },
    [handleHandsUp],
  );

  useEffect(() => {
    if (state == "STOPPED") {
      submitSolve(finalTime);
    }
  }, [state, finalTime, submitSolve]);

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("touchstart", onTouchStart, { passive: false });
    window.addEventListener("touchend", onTouchEnd, { passive: false });

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [onKeyDown, onKeyUp, onMouseDown, onMouseUp, onTouchStart, onTouchEnd]);

  return (
    <main className="h-screen p-8 flex flex-col">
      <Text className="text-xl text-center">{scramble}</Text>
      <div className="flex-1 flex flex-col justify-center">
        <Text
          className={`text-9xl text-center 
            ${state == "PRIMING" && "text-destructive"} 
            ${state == "READY" && "text-primary"}`}
        >
          {display}
        </Text>
      </div>
    </main>
  );
}

export default Timer;
