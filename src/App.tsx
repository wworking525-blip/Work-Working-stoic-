import React from 'react';
import { AnatomyExplorer } from './components/AnatomyExplorer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Box } from 'lucide-react';

function AppInner() {
  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 flex flex-col font-sans">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-13 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-black flex items-center justify-center text-white font-bold text-sm shrink-0">
              <Box className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-black tracking-wider text-black leading-none">
                STOIC
              </span>
              <span className="text-[9px] font-mono uppercase tracking-widest text-zinc-500">
                3D Anatomy Atlas
              </span>
            </div>
          </div>

          <span className="text-[11px] font-mono text-zinc-500 hidden sm:inline">
            TA2 Interactive MSK &amp; Neuro Viewer
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
        <ErrorBoundary moduleName="3D Anatomy Explorer">
          <AnatomyExplorer />
        </ErrorBoundary>
      </main>

      <footer className="border-t border-zinc-200 bg-white py-4 px-4 text-[11px] text-zinc-500 mt-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="font-semibold text-zinc-800">STOIC · Interactive 3D Anatomy Viewer</span>
          <span>Terminologia Anatomica 2 (TA2) · BodyParts3D · HRA (CC BY / CC BY-SA 4.0)</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary moduleName="STOIC 3D Anatomy" fullScreen>
      <AppInner />
    </ErrorBoundary>
  );
}
