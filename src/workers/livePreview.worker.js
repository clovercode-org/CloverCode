import { analyzePreviewEdit } from '../lib/previewEditAnalysis.js';

self.onmessage = (event) => {
  const { id, source, baseline, previousPlan, renderer } = event.data;
  self.postMessage({
    id,
    analysis: analyzePreviewEdit(source, baseline, previousPlan, renderer),
  });
};
