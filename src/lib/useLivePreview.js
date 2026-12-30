import { useEffect, useRef, useState } from 'react';
import { matchLiveValues, prepareLiveValues } from './livePreviewValues';
import { analyzePreviewEdit } from './previewEditAnalysis';

function createAnalyzer() {
  const worker = new Worker(
    new URL('../workers/livePreview.worker.js', import.meta.url),
    { type: 'module' },
  );
  let running = null;
  let pending = null;
  let sequence = 0;
  let failed = false;
  const start = (task) => {
    running = task;
    worker.postMessage({
      id: task.id,
      source: task.source,
      baseline: task.baseline,
      previousPlan: task.previousPlan,
      renderer: task.renderer,
    });
  };
  worker.onmessage = (event) => {
    if (event.data.id !== running?.id) return;
    const completed = running;
    running = null;
    completed.done(event.data.analysis);
    if (pending) {
      const next = pending;
      pending = null;
      start(next);
    }
  };
  worker.onerror = () => {
    failed = true;
    worker.terminate();
    for (const task of [running, pending]) {
      if (task)
        task.done(
          analyzePreviewEdit(
            task.source,
            task.baseline,
            task.previousPlan,
            task.renderer,
          ),
        );
    }
    running = pending = null;
  };
  return {
    analyze(source, baseline, previousPlan, renderer, done) {
      if (failed) {
        done(analyzePreviewEdit(source, baseline, previousPlan, renderer));
        return;
      }
      const task = {
        id: ++sequence,
        source,
        baseline,
        previousPlan,
        renderer,
        done,
      };
      // one running analysis and only the latest waiting edit
      if (running) pending = task;
      else start(task);
    },
    destroy() {
      worker.terminate();
    },
  };
}

export default function useLivePreview(input, previewRef) {
  const [settled, setSettled] = useState(() => ({
    ...input,
    livePlan:
      input.projectType === 'js'
        ? prepareLiveValues(input.editedSource, input.jsRenderer)
        : null,
  }));
  const size =
    input.editedSource.length +
    input.files.reduce((total, file) => total + file.content.length, 0);
  const delay = size > 100000 ? 1000 : size > 30000 ? 650 : 350;
  const liveDelay = size > 100000 ? 200 : size > 30000 ? 100 : 50;
  const analyzerRef = useRef(null);
  const functionBaseline = useRef(null);

  useEffect(() => {
    try {
      analyzerRef.current = createAnalyzer();
    } catch {
      // retain delayed restarts if workers are unavailable
    }
    return () => {
      analyzerRef.current?.destroy();
      analyzerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (input.autoPreview === false && input.projectKey === settled.projectKey)
      return;
    let active = true;
    let restartTimer;
    let timer;
    const started = Date.now();
    const sameEnvironment = [
      'projectKey',
      'projectType',
      'canvasWidth',
      'canvasHeight',
      'jsRenderer',
    ].every((key) => input[key] === settled[key]);
    if (
      input.projectType !== 'js' &&
      sameEnvironment &&
      input.editedSource === settled.editedSource &&
      input.files === settled.files &&
      input.safePreviewEntry === settled.safePreviewEntry &&
      input.liveShaderProjectFiles === settled.liveShaderProjectFiles &&
      input.watCompilation === settled.watCompilation
    )
      return;
    const restart = (plan) => {
      restartTimer = window.setTimeout(
        () => {
          if (active) setSettled({ ...input, livePlan: plan });
        },
        Math.max(0, delay - (Date.now() - started)),
      );
    };
    const analyze = () => {
      if (input.projectType !== 'js') {
        restart(null);
        return;
      }
      try {
        const done = async (analysis) => {
          if (!active) return;
          if (sameEnvironment && !analysis.valid) return;
          if (
            sameEnvironment &&
            analysis.functions &&
            (!analysis.compatible || functionBaseline.current === settled)
          ) {
            const applied = await previewRef.current?.applyLiveFunctions(
              analysis.functions,
            );
            if (!active) return;
            if (applied) {
              functionBaseline.current = settled;
              return;
            }
          }
          if (sameEnvironment && analysis.unchanged) {
            // A prior live numeric edit may have changed the running values.
            // Reverting to the baseline must restore those values without a reload.
            if (settled.livePlan)
              await previewRef.current?.applyLiveValues(settled.livePlan);
            return;
          }
          const plan = analysis.plan;
          const previous = settled.livePlan;
          if (plan && previous && sameEnvironment && analysis.compatible) {
            const applied = await previewRef.current?.applyLiveValues(plan);
            if (!active) return;
            if (applied) return;
          }
          restart(plan);
        };
        if (analyzerRef.current)
          analyzerRef.current.analyze(
            input.editedSource,
            settled.editedSource,
            settled.livePlan,
            input.jsRenderer,
            done,
          );
        else
          void done(
            analyzePreviewEdit(
              input.editedSource,
              settled.editedSource,
              settled.livePlan,
              input.jsRenderer,
            ),
          );
      } catch {
        restart(null);
      }
    };
    const frame = window.requestAnimationFrame(async () => {
      const plan =
        input.projectType === 'js' &&
        sameEnvironment &&
        functionBaseline.current !== settled
          ? matchLiveValues(settled.livePlan, input.editedSource)
          : null;
      if (plan) {
        const applied = await previewRef.current?.applyLiveValues(plan);
        if (!active || applied) return;
      }
      if (active)
        timer = window.setTimeout(
          analyze,
          Math.max(0, liveDelay - (Date.now() - started)),
        );
    });
    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.clearTimeout(restartTimer);
    };
    // settled is the running baseline, not a trigger for another compilation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, previewRef, delay, liveDelay]);

  // never show a previous project's preview while waiting for the timer
  return [
    settled.projectKey === input.projectKey ? settled : input,
    (next) =>
      setSettled({
        ...next,
        livePlan:
          next.projectType === 'js'
            ? prepareLiveValues(next.editedSource, next.jsRenderer)
            : null,
      }),
  ];
}
