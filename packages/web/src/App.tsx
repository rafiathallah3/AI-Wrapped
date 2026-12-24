import type { WrappedReport } from '@ai-wrapped/core';
import { StoryDeck } from './components/StoryDeck';
import { FALLBACK_DEMO_REPORT } from './data/fallbackDemo';

declare global {
  interface Window {
    __AI_WRAPPED_DATA__?: WrappedReport;
  }
}

export function App() {
  const report = window.__AI_WRAPPED_DATA__ ?? FALLBACK_DEMO_REPORT;
  return <StoryDeck report={report} />;
}

export default App;
