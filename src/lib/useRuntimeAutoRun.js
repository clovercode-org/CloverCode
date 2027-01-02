import { useEffect, useLayoutEffect, useRef } from 'react';

/** Restart only after a settled source edit, not when callbacks or portal refs change. */
export default function useRuntimeAutoRun({
  files,
  autoRun,
  run,
  stop,
  delay = 650,
}) {
  const actions = useRef({ run, stop });
  useLayoutEffect(() => {
    actions.current = { run, stop };
  });
  const sourceKey = JSON.stringify(files);
  useEffect(() => {
    if (!autoRun) return;
    const timer = setTimeout(() => {
      void actions.current.run();
    }, delay);
    return () => {
      clearTimeout(timer);
      actions.current.stop();
    };
  }, [sourceKey, autoRun, delay]);
}
