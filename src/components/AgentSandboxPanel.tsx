import React, { useState, useRef } from 'react';
import {
  Terminal,
  Play,
  Square,
  RotateCcw,
  Download,
  FileCode,
  AlertCircle,
  CheckCircle2,
  Copy,
  Check,
  Search,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import {
  INTERACTIONS_FREE_MODEL,
  AGENT_PERSONA_OPTIONS,
  SANDBOX_PRESET_PROMPTS,
  type AgentPersonaId,
  type AgentSandboxStep,
  type SandboxFileEntry,
  type AgentSandboxRunResponse,
  type InteractionUsageMetrics,
} from '../utils/interactionsShared';

interface AgentSandboxPanelProps {
  activeMaterial: string;
  initialPrompt?: string;
}

export const AgentSandboxPanel: React.FC<AgentSandboxPanelProps> = ({
  activeMaterial,
  initialPrompt,
}) => {
  const [persona, setPersona] = useState<AgentPersonaId>('fibonacci-analyst');
  const [prompt, setPrompt] = useState<string>(
    initialPrompt || SANDBOX_PRESET_PROMPTS[0].prompt
  );
  const [includeMaterial, setIncludeMaterial] = useState<boolean>(false);
  const [enableSearch, setEnableSearch] = useState<boolean>(false);

  const [running, setRunning] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [interactionId, setInteractionId] = useState<string>('');
  const [environmentId, setEnvironmentId] = useState<string>('');
  const [environmentToken, setEnvironmentToken] = useState<string>('');
  const [usage, setUsage] = useState<InteractionUsageMetrics | null>(null);
  const [steps, setSteps] = useState<AgentSandboxStep[]>([]);
  const [files, setFiles] = useState<SandboxFileEntry[]>([]);
  const [selectedFile, setSelectedFile] = useState<SandboxFileEntry | null>(null);
  const [streamedText, setStreamedText] = useState<string>('');
  const [outputText, setOutputText] = useState<string>('');
  const [copiedOutput, setCopiedOutput] = useState<boolean>(false);
  const abortRef = useRef<AbortController | null>(null);

  const buildWorkspaceFileUrl = (filename: string, download = false) => {
    const base = `/api/interactions/env/${encodeURIComponent(environmentId)}/files/${encodeURIComponent(filename)}`;
    const params = new URLSearchParams();
    if (download) params.set('download', '1');
    if (environmentToken) params.set('token', environmentToken);
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
    setStatusMessage(null);
    setError('Interaction run stopped by user.');
  };

  const handleResetSession = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setInteractionId('');
    setEnvironmentId('');
    setEnvironmentToken('');
    setUsage(null);
    setSteps([]);
    setFiles([]);
    setSelectedFile(null);
    setStreamedText('');
    setOutputText('');
    setStatusMessage(null);
    setError(null);
  };

  const handleCopyOutput = async (text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // Ignore if clipboard blocked
    }
    setCopiedOutput(true);
    setTimeout(() => setCopiedOutput(false), 1800);
  };

  const handleRunInteraction = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError('Enter a Python task, web fetch, or follow-up instruction before running.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunning(true);
    setError(null);
    setStreamedText('');
    setStatusMessage('Initializing workspace...');
    if (!interactionId) {
      setSteps([]);
      setFiles([]);
      setSelectedFile(null);
      setOutputText('');
      setUsage(null);
    }

    try {
      const response = await fetch('/api/interactions/agent/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(environmentToken ? { 'X-Workspace-Token': environmentToken } : {}),
        },
        signal: controller.signal,
        body: JSON.stringify({
          input: trimmed,
          persona,
          previousInteractionId: interactionId || undefined,
          environmentId: environmentId || undefined,
          environmentToken: environmentToken || undefined,
          enableSearch,
          material: includeMaterial && activeMaterial.trim() ? activeMaterial : undefined,
        }),
      });

      if (!response.ok && !response.body) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.error || `Request failed (${response.status})`);
      }

      if (!response.body) {
        throw new Error('Streaming response body is unavailable.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completedResult: AgentSandboxRunResponse | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const dataLine = frame
            .split('\n')
            .find((line) => line.startsWith('data: '));
          if (!dataLine) continue;

          const parsed = JSON.parse(dataLine.slice(6));
          if (parsed.type === 'status' && typeof parsed.message === 'string') {
            setStatusMessage(parsed.message);
          } else if (parsed.type === 'delta' && typeof parsed.text === 'string') {
            setStreamedText((prev) => prev + parsed.text);
          } else if (parsed.type === 'usage' && parsed.usage) {
            setUsage(parsed.usage as InteractionUsageMetrics);
          } else if (parsed.type === 'step' && parsed.step) {
            setSteps((prev) => [...prev, parsed.step as AgentSandboxStep]);
          } else if (parsed.type === 'completed' && parsed.result) {
            completedResult = parsed.result as AgentSandboxRunResponse;
          } else if (parsed.type === 'error') {
            throw new Error(parsed.error || 'Gemini Interactions request failed.');
          }
        }
      }

      if (completedResult) {
        setInteractionId(completedResult.interactionId);
        setEnvironmentId(completedResult.environmentId);
        if (completedResult.environmentToken) {
          setEnvironmentToken(completedResult.environmentToken);
        }
        setOutputText(completedResult.outputText);
        setStreamedText('');
        if (completedResult.usage) {
          setUsage(completedResult.usage);
        }
        setFiles(completedResult.files || []);
        if (completedResult.files?.length > 0) {
          setSelectedFile(completedResult.files[0]);
        }
        setStatusMessage(null);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setStatusMessage(null);
      setStreamedText('');
      setError(err?.message || 'Unable to run tool agent task.');
    } finally {
      abortRef.current = null;
      setRunning(false);
    }
  };

  const displayedOutput = outputText || streamedText;

  return (
    <div className="space-y-4" data-testid="agent-sandbox-panel">
      {/* Task Input & Presets */}
      <form
        onSubmit={handleRunInteraction}
        className="border border-[#E5E5E5] rounded-xl p-4 bg-[#FFFFFF] text-[#000000] space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#000000]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[#000000]">
              Interactive Python, Web Fetch &amp; PDF Agent
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Agent specialist persona"
              data-testid="agent-persona-select"
              value={persona}
              onChange={(e) => setPersona(e.target.value as AgentPersonaId)}
              className="text-[11px] font-mono px-2 py-0.5 rounded border border-[#262626] bg-[#FFFFFF] text-[#000000]"
            >
              {AGENT_PERSONA_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#000000] text-[#FFFFFF] font-bold">
              {INTERACTIONS_FREE_MODEL}
            </span>
            {interactionId && (
              <button
                type="button"
                onClick={handleResetSession}
                className="flex items-center gap-1 px-2 py-0.5 rounded border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[11px] font-semibold text-[#333333]"
              >
                <RotateCcw className="w-3 h-3" />
                <span>New Session</span>
              </button>
            )}
          </div>
        </div>

        {/* Preset Prompt Chips */}
        <div className="flex flex-wrap gap-1.5">
          {SANDBOX_PRESET_PROMPTS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setPersona(preset.persona);
                setPrompt(preset.prompt);
                setError(null);
              }}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors ${
                prompt === preset.prompt
                  ? 'bg-[#000000] text-[#FFFFFF] border-[#000000]'
                  : 'bg-[#F5F5F5] text-[#222222] border-[#E5E5E5] hover:border-[#000000]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="agent-prompt-input"
            className="block text-[11px] font-semibold text-[#333333]"
          >
            {interactionId
              ? 'Follow-up instruction (continues active interaction & workspace):'
              : 'Describe a Python script, web fetch, PDF export, or file task:'}
          </label>
          <textarea
            id="agent-prompt-input"
            data-testid="agent-prompt-input"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            placeholder="Write a Python script that generates the first 20 Fibonacci numbers and saves them to fibonacci.txt..."
            className="w-full text-xs font-mono p-3 rounded-lg border border-[#262626] bg-[#FFFFFF] text-[#000000] placeholder-[#888888] focus:outline-none focus:ring-1 focus:ring-[#000000] leading-relaxed"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#333333]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeMaterial}
                onChange={(e) => setIncludeMaterial(e.target.checked)}
                className="accent-black"
              />
              <span>Seed study notes into workspace</span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enableSearch}
                onChange={(e) => setEnableSearch(e.target.checked)}
                className="accent-black"
              />
              <Search className="w-3 h-3" />
              <span>Google Search grounding</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            {running && (
              <button
                type="button"
                data-testid="agent-stop-button"
                onClick={handleStopStream}
                className="px-3 py-2 rounded-lg border border-[#262626] bg-[#FFFFFF] hover:bg-[#F5F5F5] text-[#000000] text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            )}
            <button
              type="submit"
              data-testid="agent-run-button"
              disabled={running}
              className="px-4 py-2 rounded-lg bg-[#000000] hover:bg-[#262626] text-[#FFFFFF] text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {running
                  ? 'Streaming...'
                  : interactionId
                  ? 'Run Follow-Up'
                  : 'Run Tool Agent'}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          data-testid="agent-error-banner"
          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#121212] border border-[#262626] text-xs text-[#FFFFFF]"
        >
          <AlertCircle className="w-4 h-4 text-[#FFFFFF] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-bold">Execution Error</div>
            <div className="text-[#E5E5E5] leading-relaxed">{error}</div>
          </div>
        </div>
      )}

      {/* Live Status Indicator */}
      {running && statusMessage && (
        <div className="border border-[#262626] rounded-xl p-3 bg-[#121212] text-[#FFFFFF] flex items-center gap-2.5 text-xs font-mono">
          <div className="w-3.5 h-3.5 border-2 border-[#FFFFFF]/30 border-t-[#FFFFFF] rounded-full animate-spin shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Active Interaction Metadata Strip */}
      {(interactionId || environmentId || usage) && (
        <div className="border border-[#262626] rounded-xl p-3 bg-[#121212] text-[#FFFFFF] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-3">
            {interactionId && (
              <span data-testid="interaction-id-badge" className="flex items-center gap-1.5">
                <span className="text-[#888888]">Interaction ID:</span>
                <span className="px-1.5 py-0.5 rounded bg-[#262626] text-[#FFFFFF]">
                  {interactionId}
                </span>
              </span>
            )}
            {environmentId && (
              <span data-testid="environment-id-badge" className="flex items-center gap-1.5">
                <span className="text-[#888888]">Environment ID:</span>
                <span className="px-1.5 py-0.5 rounded bg-[#262626] text-[#FFFFFF]">
                  {environmentId}
                </span>
              </span>
            )}
            {usage?.total_tokens != null && (
              <span data-testid="usage-badge" className="flex items-center gap-1.5">
                <span className="text-[#888888]">Tokens:</span>
                <span className="px-1.5 py-0.5 rounded bg-[#262626] text-[#FFFFFF]">
                  {usage.total_tokens.toLocaleString()}
                </span>
              </span>
            )}
          </div>
          {outputText && (
            <button
              type="button"
              onClick={() => handleCopyOutput(outputText)}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFFFFF] text-[#000000] font-sans font-bold text-[11px]"
            >
              {copiedOutput ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedOutput ? 'Copied' : 'Copy Output'}</span>
            </button>
          )}
        </div>
      )}

      {/* Execution Steps Trace ("Proof of Work") */}
      {steps.length > 0 && (
        <div className="border border-[#E5E5E5] rounded-xl p-4 bg-[#FFFFFF] text-[#000000] space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#555555]">
            Execution Trace ({steps.length} events)
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {steps.map((step) => {
              if (step.type === 'model_output') return null;

              return (
                <div
                  key={step.id}
                  data-testid={`agent-step-${step.type}`}
                  className={`rounded-lg border p-2.5 text-xs space-y-1.5 ${
                    step.isError
                      ? 'border-[#000000] bg-[#121212] text-[#FFFFFF]'
                      : step.type === 'function_call'
                      ? 'border-[#262626] bg-[#FAFAFA]'
                      : step.type === 'function_result'
                      ? 'border-[#E5E5E5] bg-[#F5F5F5]'
                      : 'border-[#E5E5E5] bg-[#FFFFFF]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold flex items-center gap-1.5">
                      <ChevronRight className="w-3 h-3 shrink-0" />
                      <span>{step.title}</span>
                    </span>
                    <span className="text-[10px] font-mono uppercase opacity-60">
                      {step.type}
                    </span>
                  </div>

                  {step.detail && (
                    <div className="text-xs leading-relaxed whitespace-pre-wrap text-[#333333] pl-4">
                      {step.detail}
                    </div>
                  )}

                  {step.toolArgs && (
                    <pre className="text-[11px] font-mono bg-[#000000] text-[#FFFFFF] p-2 rounded overflow-x-auto max-h-36">
                      {JSON.stringify(step.toolArgs, null, 2)}
                    </pre>
                  )}

                  {step.toolResult && (
                    <pre className="text-[11px] font-mono bg-[#FFFFFF] text-[#000000] border border-[#E5E5E5] p-2 rounded overflow-x-auto max-h-40">
                      {step.toolResult}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Workspace Files Generated / Available */}
      {files.length > 0 && environmentId && (
        <div
          data-testid="workspace-files"
          className="border border-[#E5E5E5] rounded-xl p-4 bg-[#FFFFFF] text-[#000000] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
              <FileCode className="w-4 h-4" />
              <span>Workspace Files ({files.length})</span>
            </div>
            {selectedFile && (
              <div className="flex items-center gap-2">
                {selectedFile.isBinary && (
                  <a
                    href={buildWorkspaceFileUrl(selectedFile.name)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 px-2.5 py-1 rounded border border-[#262626] bg-[#FFFFFF] text-[#000000] text-[11px] font-bold hover:bg-[#F5F5F5]"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open PDF</span>
                  </a>
                )}
                <a
                  href={buildWorkspaceFileUrl(selectedFile.name, true)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#000000] text-[#FFFFFF] text-[11px] font-bold hover:bg-[#262626]"
                >
                  <Download className="w-3 h-3" />
                  <span>Download {selectedFile.name}</span>
                </a>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {files.map((file) => (
              <button
                key={file.name}
                type="button"
                onClick={() => setSelectedFile(file)}
                className={`px-2.5 py-1 rounded font-mono text-[11px] border transition-colors ${
                  selectedFile?.name === file.name
                    ? 'bg-[#000000] text-[#FFFFFF] border-[#000000]'
                    : 'bg-[#F5F5F5] text-[#222222] border-[#E5E5E5] hover:border-[#000000]'
                }`}
              >
                {file.name} ({file.sizeBytes} B)
              </button>
            ))}
          </div>

          {selectedFile && selectedFile.isImage && (
            <div className="bg-[#FFFFFF] p-3 rounded-lg border border-[#E5E5E5] flex flex-col items-center gap-2">
              <img
                src={buildWorkspaceFileUrl(selectedFile.name)}
                alt={selectedFile.name}
                className="max-h-64 w-auto object-contain rounded border border-[#E5E5E5]"
              />
            </div>
          )}

          {selectedFile && !selectedFile.isBinary && !selectedFile.isImage && (
            <pre className="text-[11px] font-mono bg-[#121212] text-[#FFFFFF] p-3 rounded-lg border border-[#262626] overflow-x-auto max-h-48 whitespace-pre-wrap">
              {selectedFile.preview || '(empty file)'}
            </pre>
          )}

          {selectedFile && selectedFile.isBinary && !selectedFile.isImage && (
            <div className="text-xs font-mono bg-[#F5F5F5] text-[#111111] p-3 rounded-lg border border-[#E5E5E5] flex items-center justify-between">
              <span>PDF document ready ({selectedFile.sizeBytes.toLocaleString()} bytes)</span>
              <span className="text-[11px] text-[#555555]">Use Open PDF or Download above</span>
            </div>
          )}
        </div>
      )}

      {/* Final or Live-Streamed Output */}
      {displayedOutput && (
        <div
          data-testid="agent-final-output"
          className="border border-[#000000] rounded-xl p-4 bg-[#FFFFFF] text-[#000000] space-y-2"
        >
          <div className="flex items-center gap-2 border-b border-[#E5E5E5] pb-2">
            <CheckCircle2 className="w-4 h-4 text-[#000000]" />
            <span className="text-xs font-bold uppercase tracking-wider">
              {running && !outputText ? 'Streaming Output' : 'Output'}
            </span>
          </div>
          <div className="text-xs leading-relaxed whitespace-pre-wrap font-sans text-[#111111]">
            {displayedOutput}
          </div>
        </div>
      )}
    </div>
  );
};
