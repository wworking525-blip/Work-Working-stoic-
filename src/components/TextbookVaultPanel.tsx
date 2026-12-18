import React, { useState, useEffect, useRef } from 'react';
import {
  Database,
  Upload,
  Search,
  BookOpen,
  Plus,
  CheckCircle2,
  AlertCircle,
  FileText,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import type {
  TextbookStoreSummary,
  IndexedTextbookDoc,
  GroundingAttribution,
} from '../utils/textbookStore';

interface TextbookVaultPanelProps {
  activeMaterial?: string;
  activeSourceName?: string;
}

export const TextbookVaultPanel: React.FC<TextbookVaultPanelProps> = ({
  activeMaterial = '',
  activeSourceName = 'Study Material',
}) => {
  const [stores, setStores] = useState<TextbookStoreSummary[]>([]);
  const [documents, setDocuments] = useState<IndexedTextbookDoc[]>([]);
  const [selectedStore, setSelectedStore] = useState<string>('');
  const [newStoreName, setNewStoreName] = useState<string>('');
  const [loadingStores, setLoadingStores] = useState(false);
  const [creatingStore, setCreatingStore] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const [question, setQuestion] = useState<string>('');
  const [querying, setQuerying] = useState(false);
  const [answer, setAnswer] = useState<string>('');
  const [attributions, setAttributions] = useState<GroundingAttribution[]>([]);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadStores = async () => {
    setLoadingStores(true);
    setError(null);
    try {
      const res = await fetch('/api/textbooks/stores');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not load textbook stores.');
      }
      const fetchedStores: TextbookStoreSummary[] = data.stores || [];
      setStores(fetchedStores);
      setDocuments(data.documents || []);
      if (!selectedStore && fetchedStores.length > 0) {
        setSelectedStore(fetchedStores[0].name);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to connect to textbook indexing service.');
    } finally {
      setLoadingStores(false);
    }
  };

  useEffect(() => {
    loadStores();
  }, []);

  const handleCreateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = newStoreName.trim() || 'Medical_Textbooks_Store';
    setCreatingStore(true);
    setError(null);
    try {
      const res = await fetch('/api/textbooks/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: label }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create textbook vault.');
      }
      if (data.store?.name) {
        setStores((prev) => [data.store, ...prev]);
        setSelectedStore(data.store.name);
        setNewStoreName('');
      }
    } catch (err: any) {
      setError(err?.message || 'Could not create textbook vault.');
    } finally {
      setCreatingStore(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError(null);
    setUploadStatus(`Uploading and vector-indexing "${file.name}"...`);

    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/textbooks/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeName: selectedStore || undefined,
          storeDisplayName: newStoreName.trim() || 'Medical_Textbooks_Store',
          filename: file.name,
          displayName: file.name.replace(/\.[^.]+$/, ''),
          mimeType: file.type,
          base64Data,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Textbook upload failed.');
      }

      if (data.store?.name) {
        setSelectedStore(data.store.name);
        setStores((prev) =>
          prev.some((s) => s.name === data.store.name) ? prev : [data.store, ...prev]
        );
      }
      if (data.document) {
        setDocuments((prev) => [data.document, ...prev]);
      }
      setUploadStatus(`Indexed "${file.name}" successfully. Ready for triangulated Q&A.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to upload textbook.');
      setUploadStatus(null);
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleIndexActiveMaterial = async () => {
    if (!activeMaterial.trim() || activeMaterial.trim().length < 20) {
      setError('Active study material must contain at least 20 characters to index.');
      return;
    }

    setUploading(true);
    setError(null);
    setUploadStatus(`Indexing "${activeSourceName}" into textbook vault...`);
    try {
      const safeFilename = `${activeSourceName.replace(/[^\w.-]+/g, '_').slice(0, 48) || 'study_notes'}.txt`;
      const res = await fetch('/api/textbooks/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeName: selectedStore || undefined,
          storeDisplayName: newStoreName.trim() || 'Medical_Textbooks_Store',
          filename: safeFilename,
          displayName: activeSourceName,
          mimeType: 'text/plain',
          textContent: activeMaterial,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not index current notes.');
      }
      if (data.store?.name) {
        setSelectedStore(data.store.name);
        setStores((prev) =>
          prev.some((s) => s.name === data.store.name) ? prev : [data.store, ...prev]
        );
      }
      if (data.document) {
        setDocuments((prev) => [data.document, ...prev]);
      }
      setUploadStatus(`Indexed "${activeSourceName}" into vector vault.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to index study material.');
      setUploadStatus(null);
    } finally {
      setUploading(false);
    }
  };

  const handleTriangulateQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    if (!selectedStore) {
      setError('Create or select a textbook vault and upload at least one document first.');
      return;
    }

    setQuerying(true);
    setError(null);
    setAnswer('');
    setAttributions([]);

    try {
      const res = await fetch('/api/textbooks/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeNames: [selectedStore],
          question: question.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Textbook query failed.');
      }
      setAnswer(data.answer || '');
      setAttributions(Array.isArray(data.sources) ? data.sources : []);
    } catch (err: any) {
      setError(err?.message || 'Unable to query textbook vault.');
    } finally {
      setQuerying(false);
    }
  };

  const storeDocs = selectedStore
    ? documents.filter((d) => d.storeName === selectedStore)
    : documents;

  return (
    <div className="space-y-4">
      {/* Header & Store Controls */}
      <div className="border border-zinc-200 rounded-lg p-4 bg-white shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-black" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
                Private Textbook Vault &amp; Data Triangulation
              </h3>
            </div>
            <p className="text-[11px] text-zinc-500 mt-1 leading-relaxed">
              Upload full PDF or text textbooks into an indexed vector store. Ask complex questions to cross-reference multiple chapters and receive clear, original explanations without copy-pasting raw blocks.
            </p>
          </div>
          <button
            type="button"
            onClick={loadStores}
            disabled={loadingStores}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-zinc-200 text-[11px] font-medium text-zinc-700 hover:border-black hover:text-black transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${loadingStores ? 'animate-spin' : ''}`} />
            <span>Refresh Vaults</span>
          </button>
        </div>

        {/* Store Selector + Create New Store */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 block">
              Active Textbook Store
            </label>
            <select
              value={selectedStore}
              onChange={(e) => setSelectedStore(e.target.value)}
              className="w-full text-xs px-3 py-2 rounded border border-zinc-200 bg-zinc-50 text-zinc-900 focus:outline-none focus:border-black"
            >
              {stores.length === 0 ? (
                <option value="">No vaults yet — create or upload below</option>
              ) : (
                stores.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.displayName}
                    {typeof s.activeDocumentsCount === 'number'
                      ? ` (${s.activeDocumentsCount} docs)`
                      : ''}
                  </option>
                ))
              )}
            </select>
          </div>

          <form onSubmit={handleCreateStore} className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 block">
              Create New Textbook Vault
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newStoreName}
                onChange={(e) => setNewStoreName(e.target.value)}
                placeholder="e.g. Anatomy_Physiology_Vault"
                className="flex-1 text-xs px-3 py-2 rounded border border-zinc-200 focus:outline-none focus:border-black"
              />
              <button
                type="submit"
                disabled={creatingStore}
                className="px-3 py-2 rounded bg-black text-white text-xs font-medium hover:bg-zinc-800 transition-colors disabled:opacity-50 flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{creatingStore ? 'Creating...' : 'Create'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Upload Actions */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.md,.csv,.json"
            onChange={handleUploadFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded bg-black text-white text-xs font-medium hover:bg-zinc-800 transition-colors disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Indexing Textbook...' : 'Upload PDF / TXT Textbook'}</span>
          </button>

          <button
            type="button"
            onClick={handleIndexActiveMaterial}
            disabled={uploading || !activeMaterial.trim()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded border border-zinc-300 text-zinc-800 text-xs font-medium hover:border-black hover:bg-zinc-50 transition-colors disabled:opacity-50"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Index Current Study Notes</span>
          </button>
        </div>

        {uploadStatus && (
          <div className="flex items-center gap-2 text-xs bg-zinc-50 border border-zinc-200 rounded px-3 py-2 text-zinc-800">
            <CheckCircle2 className="w-3.5 h-3.5 text-black shrink-0" />
            <span>{uploadStatus}</span>
          </div>
        )}

        {/* Indexed Documents List */}
        {storeDocs.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Recently Indexed Textbooks ({storeDocs.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {storeDocs.slice(0, 6).map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded border border-zinc-200 bg-zinc-50/70 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-zinc-700 shrink-0" />
                    <span className="font-medium text-zinc-900 truncate">{doc.displayName}</span>
                  </div>
                  <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                    {(doc.sizeBytes / 1024).toFixed(1)} KB
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Triangulated Question Input */}
      <form
        onSubmit={handleTriangulateQuery}
        className="border border-zinc-200 rounded-lg p-4 bg-white shadow-sm space-y-3"
      >
        <label className="text-xs font-bold uppercase tracking-wider text-zinc-900 block">
          Ask &amp; Cross-Reference Across Indexed Textbooks:
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. Explain how preload and afterload regulate cardiac output, cross-referencing definitions..."
            className="flex-1 text-xs px-3 py-2.5 rounded border border-zinc-200 focus:outline-none focus:border-black"
          />
          <button
            type="submit"
            disabled={querying || !question.trim()}
            className="px-5 py-2.5 rounded bg-black text-white text-xs font-medium hover:bg-zinc-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 shrink-0"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{querying ? 'Triangulating...' : 'Triangulate & Explain'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="flex items-start gap-2 p-3 bg-zinc-50 border border-zinc-400 rounded text-xs text-zinc-800">
          <AlertCircle className="w-4 h-4 text-black shrink-0 mt-0.5" />
          <div>{error}</div>
        </div>
      )}

      {answer && (
        <div className="border border-zinc-200 rounded-lg p-5 bg-white shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-zinc-100 pb-3">
            <Sparkles className="w-4 h-4 text-black" />
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-900">
              Cross-Referenced Textbook Synthesis
            </span>
          </div>

          <div className="text-xs text-zinc-800 leading-relaxed whitespace-pre-line font-sans">
            {answer}
          </div>

          {attributions.length > 0 && (
            <div className="pt-3 border-t border-zinc-100 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                Cross-Referenced Textbook Sections ({attributions.length})
              </div>
              <div className="space-y-2">
                {attributions.map((src, idx) => (
                  <div
                    key={`${src.title}-${idx}`}
                    className="p-2.5 rounded border border-zinc-200 bg-zinc-50 text-xs space-y-1"
                  >
                    <div className="font-semibold text-zinc-900">{src.title}</div>
                    {src.snippet && (
                      <p className="text-[11px] text-zinc-600 leading-relaxed">{src.snippet}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
