export const INTERACTIONS_FREE_MODEL = 'gemini-4-hydrogen';

export type AgentPersonaId = 'general-analyst' | 'fibonacci-analyst' | 'clinical-quant' | 'research-synthesizer';

export interface AgentPersonaOption {
  id: AgentPersonaId;
  label: string;
  description: string;
}

export const AGENT_PERSONA_OPTIONS: AgentPersonaOption[] = [
  {
    id: 'general-analyst',
    label: 'general-analyst',
    description: 'General Python, web fetch, and PDF report tools',
  },
  {
    id: 'fibonacci-analyst',
    label: 'fibonacci-analyst',
    description: 'Number theory, sequence generation, distribution plots & PDF reports',
  },
  {
    id: 'clinical-quant',
    label: 'clinical-quant',
    description: 'Physiology formulas, hemodynamic tables & clinical summaries',
  },
  {
    id: 'research-synthesizer',
    label: 'research-synthesizer',
    description: 'Web article fetching, Top-N digests & multi-page PDF export',
  },
];

export interface AgentSandboxStep {
  id: string;
  type: 'thought' | 'function_call' | 'function_result' | 'model_output' | 'status';
  title: string;
  detail?: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  toolResult?: string;
  isError?: boolean;
  timestamp: string;
}

export interface SandboxFileEntry {
  name: string;
  sizeBytes: number;
  preview?: string;
  isBinary?: boolean;
  isImage?: boolean;
}

export interface InteractionUsageMetrics {
  total_input_tokens?: number;
  total_output_tokens?: number;
  total_tokens?: number;
  total_thought_tokens?: number;
}

export interface AgentSandboxRunResponse {
  interactionId: string;
  environmentId: string;
  environmentToken?: string;
  model: string;
  persona?: AgentPersonaId;
  outputText: string;
  steps: AgentSandboxStep[];
  files: SandboxFileEntry[];
  usage?: InteractionUsageMetrics;
}

export interface SandboxPresetPrompt {
  id: string;
  label: string;
  persona: AgentPersonaId;
  prompt: string;
}

export const SANDBOX_PRESET_PROMPTS: SandboxPresetPrompt[] = [
  {
    id: 'fibonacci-file',
    label: 'Fibonacci Script & File Verification',
    persona: 'fibonacci-analyst',
    prompt:
      'Write a Python script that generates the first 20 Fibonacci numbers and saves them to fibonacci.txt. Then read the file and print its contents.',
  },
  {
    id: 'primes-distribution-pdf',
    label: 'First 50 Primes Plot → PDF',
    persona: 'fibonacci-analyst',
    prompt:
      'Generate the first 50 prime numbers, plot their distribution, and save a PDF report.',
  },
  {
    id: 'hacker-news-pdf',
    label: 'Hacker News Top 5 → PDF',
    persona: 'research-synthesizer',
    prompt:
      'Read Hacker News, summarize the top 5 stories, and save the results as a PDF.',
  },
  {
    id: 'poiseuille-hemodynamics',
    label: 'Hemodynamic Resistance Simulation',
    persona: 'clinical-quant',
    prompt:
      'Write and run a Python script (hemodynamics.py) modeling Poiseuille vascular resistance across vessel radii from 1.0 mm to 3.0 mm (in 0.5 mm increments), save a formatted table to resistance_table.txt, and explain the physiological takeaway.',
  },
];
