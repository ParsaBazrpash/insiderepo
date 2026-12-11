import { Suspense } from "react";
import { AnalysisWorkspace } from "../../components/workspace/analysis-workspace";

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={<div className="workspace-state">Loading workspace…</div>}
    >
      <AnalysisWorkspace />
    </Suspense>
  );
}
