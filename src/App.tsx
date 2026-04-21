import React, { useState, useRef, useEffect, ChangeEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { GoogleGenAI } from '@google/genai';
import { Download, Sparkles, Tag, GitPullRequest, ShieldCheck, BookOpen, Upload, Loader2, ListChecks, BookMarked, MessageSquare, FileText, AlertTriangle, Activity, BarChart3, Settings2, FileArchive, Edit3, Eye } from 'lucide-react';
import { extractTextFromPDF, getPdfPageCount, trimPDF } from './lib/pdfUtils';
import WowVisualizations, { VisualizerType } from './components/Visualizers';

const getAI = () => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

const MAGICS = [
  { id: 'reorg', label: 'AI Reorganization', icon: Sparkles, color: 'text-amber-500', bg: 'bg-amber-50', prompt: 'Restructure the notes into a logical regulatory framework sequence without altering facts. Ensure headers are cleanly formatted.' },
  { id: 'action', label: 'AI Action Items', icon: ListChecks, color: 'text-emerald-500', bg: 'bg-emerald-50', prompt: 'Extract uncompleted tasks, follow-ups, and deficiencies from the document, structuring them into a markdown table with columns: Action, Owner, Priority, Source Note.' },
  { id: 'keywords', label: 'AI Keywords', icon: Tag, color: 'text-blue-500', bg: 'bg-blue-50', prompt: 'Identify critical regulatory terminology, medical devices, and constraints in the text and emphasize them deeply by wrapping them in bold markdown (**keyword**).' },
  { id: 'summary', label: 'Executive Summary', icon: MessageSquare, color: 'text-sky-500', bg: 'bg-sky-50', prompt: 'Distill the document into a high-level executive summary tailored for management. Use bullet points.' },
  { id: 'glossary', label: 'AI Glossary', icon: BookMarked, color: 'text-purple-500', bg: 'bg-purple-50', prompt: 'Scan the document for medical/regulatory jargon and append a comprehensive translation/definition markdown table at the end.' },
  { id: 'format', label: 'Format Polisher', icon: FileText, color: 'text-pink-500', bg: 'bg-pink-50', prompt: 'Standardize bullets, indentations, headers, and spacing instantly based on TFDA/FDA template standards. Clean up the markdown strictly.' },
  { id: 'compliance', label: 'Compliance Matrix Builder', icon: ShieldCheck, color: 'text-indigo-500', bg: 'bg-indigo-50', prompt: 'Instantly map raw text claims directly against ISO 13485 or 21 CFR Part 820 clauses. Create a mapping table.' },
  { id: 'risk', label: 'Risk Simulator', icon: AlertTriangle, color: 'text-orange-500', bg: 'bg-orange-50', prompt: 'Project adversarial audit risks or product failure modes based on the given context. Detail them clearly.' },
  { id: 'contradiction', label: 'Contradiction Detector', icon: GitPullRequest, color: 'text-rose-500', bg: 'bg-rose-50', prompt: 'Cross-examine the text to flag conflicting clinical claims, mismatched dates, or inconsistent measurements. Prepend findings as a checklist at the top.' },
];

export default function App() {
  const [model, setModel] = useState("gemini-2.5-pro");
  const [lang, setLang] = useState("Traditional Chinese");
  const [visualizerType, setVisualizerType] = useState<VisualizerType>("confetti");
  const [isWowActive, setIsWowActive] = useState(false);

  // PDF State
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfName, setPdfName] = useState<string>('');
  const [pageRange, setPageRange] = useState({ start: 1, end: 1 });
  const [totalPages, setTotalPages] = useState(0);

  // Text/Input State
  const [inputText, setInputText] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [isIterative, setIsIterative] = useState(false);
  const [outputMd, setOutputMd] = useState("# System Ready\nPlease upload a PDF or enter notes to begin processing.");
  const [isEditingMd, setIsEditingMd] = useState(false);

  // Dashboard & Logging
  const [isProcessing, setIsProcessing] = useState(false);
  const [systemStatus, setSystemStatus] = useState("Idle");
  const [liveLogs, setLiveLogs] = useState<string[]>(["====== SYSTEM LOG ======"]);
  const [metrics, setMetrics] = useState({ tokens: 0, complexity: 0, runs: 0, time: 0 });
  const logsEndRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [liveLogs]);

  const addLog = (msg: string) => {
    setLiveLogs(prev => [...prev.slice(-49), `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    addLog(`> Loading PDF: ${file.name}...`);
    try {
      const buffer = await file.arrayBuffer();
      // Use .slice(0) to prevent the worker from detaching the buffer we just read
      const pages = await getPdfPageCount(buffer.slice(0));
      setPdfFile(file);
      setPdfName(file.name);
      setTotalPages(pages);
      setPageRange({ start: 1, end: pages });
      addLog(`> Valid PDF Loaded. Total Pages: ${pages}`);
    } catch (err: any) {
      addLog(`> ERROR Loading PDF: ${err.message}`);
      alert("Failed to parse PDF properly.");
    }
  };

  const handleDownloadTrimmed = async () => {
    if (!pdfFile) return;
    try {
      addLog(`> Trimming PDF (${pageRange.start} to ${pageRange.end})...`);
      const buffer = await pdfFile.arrayBuffer();
      const trimmedBytes = await trimPDF(buffer, pageRange.start, pageRange.end);
      const blob = new Blob([trimmedBytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `trimmed_${pageRange.start}-${pageRange.end}_${pdfName}`;
      document.body.appendChild(a);
      a.click();
      URL.revokeObjectURL(url);
      addLog(`> Trimmed PDF Downloaded.`);
    } catch (err: any) {
      addLog(`> ERROR Trimming PDF: ${err.message}`);
    }
  };

  const processEngine = async () => {
    if (!pdfFile && !inputText.trim()) {
      alert("Please upload a PDF or enter notes first.");
      return;
    }
    const startTime = Date.now();
    setIsProcessing(true);
    setSystemStatus("Scanning & Extracting...");
    
    try {
      let rawText = inputText;
      
      if (pdfFile) {
        addLog(`> Extracting text from PDF pages ${pageRange.start} through ${pageRange.end}...`);
        const buffer = await pdfFile.arrayBuffer();
        rawText = await extractTextFromPDF(buffer.slice(0), pageRange.start, pageRange.end);
        addLog(`> Text extraction complete. Sourced length: ${rawText.length}`);
      }

      setSystemStatus("Reasoning & Generating...");
      addLog(`> Formatting prompts and routing to ${model}...`);
      
      const prompt = `You are a senior regulatory affairs assistant. Your task is to process the following notes/document and generate a comprehensive markdown summary.
      
CRITICAL INSTRUCTIONS:
1. OUTPUT LANGUAGE: MUST BE **${lang}**.
2. LENGTH LIMIT: The final output MUST strictly be between 3000 to 4000 words. Expand heavily on critical analysis, regulatory context, and implications.
3. STRUCTURE REQUIREMENTS:
   - Exactly 5 Markdown tables summarizing clinical, biomechanical, metrics, or regulatory data.
   - EXACTLY 20 key entities (organizations, standards, devices, critical terminology) identified with detailed inline context. Format as a distinct section or list.
   - End with EXACTLY 20 comprehensive follow-up questions tailored to anomalies, gaps, or risks discovered.
4. HIGHLIGHTING: Important regulatory keywords must be wrapped in bold (**keyword**).

${isIterative ? `--- PREVIOUS SUMMARY TO REFINE & KEEP --- \n${outputMd}\n------------------\n` : ''}

USER CUSTOM INSTRUCTIONS:
${customPrompt || 'None'}

DOCUMENT TEXT:
${rawText}
`;
      
      const response = await getAI().models.generateContent({
        model: model,
        contents: prompt,
      });

      const text = response.text || "";
      setOutputMd(text);
      
      const timeSec = ((Date.now() - startTime) / 1000).toFixed(1);
      setMetrics(prev => ({
        runs: prev.runs + 1,
        tokens: prev.tokens + Math.floor(text.length / 3),
        complexity: Math.min(100, Math.max(10, Math.floor(text.length / 100))),
        time: parseFloat(timeSec)
      }));
      
      addLog(`> Execution finished in ${timeSec}s. Rendering Visualizations.`);
      setSystemStatus("Task Completed!");
      setIsWowActive(true);
    } catch (err: any) {
      addLog(`> ERROR: ${err.message}`);
      setSystemStatus("Error in Pipeline");
    } finally {
      setTimeout(() => setIsProcessing(false), 2000);
    }
  };

  const applyMagic = async (magicName: string, magicPrompt: string) => {
    if (!outputMd.trim() || outputMd.includes("# System Ready")) {
      alert("Please generate a base document first.");
      return;
    }
    const startTime = Date.now();
    setIsProcessing(true);
    setSystemStatus(`Applying ${magicName}...`);
    addLog(`> Initializing Magic Feature: ${magicName}...`);
    
    try {
      const prompt = `You are an expert regulatory affairs AI. Based on the following markdown document, ${magicPrompt}. 
      OUTPUT THE ENTIRE REVISED DOCUMENT OR THE REQUESTED ADDITIONS IN MARKDOWN. Output language MUST be ${lang}.
      Keep important regulatory keywords bolded (**keyword**).
      
      Document:
      ${outputMd}`;
      
      const response = await getAI().models.generateContent({
        model: model,
        contents: prompt,
      });
      
      const text = response.text || "";
      setOutputMd(text);
      
      const timeSec = ((Date.now() - startTime) / 1000).toFixed(1);
      setMetrics(prev => ({
        runs: prev.runs + 1,
        tokens: prev.tokens + Math.floor(text.length / 3),
        complexity: Math.min(100, Math.max(10, prev.complexity + 5)),
        time: parseFloat(timeSec)
      }));

      addLog(`> Magic ${magicName} applied in ${timeSec}s.`);
      setSystemStatus("Task Completed!");
      setIsWowActive(true);
    } catch (err: any) {
      addLog(`> ERROR: ${err.message}`);
      setSystemStatus("Error Applying Magic");
    } finally {
      setTimeout(() => setIsProcessing(false), 2000);
    }
  };

  return (
    <div className="flex h-screen w-full bg-slate-50 font-sans text-slate-900 overflow-hidden relative">
      <style>{`
        .markdown-content strong { color: #f43f5e !important; font-weight: 700; }
        .markdown-content table { width: 100%; border-collapse: collapse; margin-top: 1rem; margin-bottom: 1rem; text-align: left; }
        .markdown-content th, .markdown-content td { border: 1px solid #cbd5e1; padding: 0.75rem; }
        .markdown-content th { background-color: #f8fafc; font-weight: bold; color: #334155; }
        .markdown-content h1, .markdown-content h2, .markdown-content h3 { border-bottom: 1px solid #e2e8f0; padding-bottom: 0.5rem; margin-top: 1.5rem; margin-bottom: 0.75rem; color: #1e293b; }
        .markdown-content ul, .markdown-content ol { padding-left: 1.5rem; margin-bottom: 1rem; }
        .markdown-content li { margin-bottom: 0.25rem; }
      `}</style>
      
      <WowVisualizations type={visualizerType} isActive={isWowActive} onComplete={() => setIsWowActive(false)} />

      {/* Floating Real-Time Indicator */}
      {isProcessing && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[60] bg-slate-900 border border-slate-700 shadow-[0_0_30px_rgba(99,102,241,0.5)] rounded-full px-6 py-3 flex items-center gap-4 animate-bounce">
          <div className="relative flex items-center justify-center w-6 h-6 shrink-0">
            <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />
            <div className="absolute inset-0 rounded-full border-2 border-indigo-500/20 animate-ping"></div>
          </div>
          <div className="flex flex-col min-w-[200px]">
            <span className="text-white font-bold text-sm leading-tight">{systemStatus}</span>
            <span className="text-indigo-300 text-[10px] font-mono leading-tight truncate max-w-[280px]">
              {liveLogs[liveLogs.length - 1]}
            </span>
          </div>
        </div>
      )}

      {/* Sidebar */}
      <aside className="w-80 bg-white border-r border-slate-200 flex flex-col shrink-0 z-20 shadow-xl overflow-y-auto">
        <div className="p-4 border-b border-slate-800 bg-slate-900 text-white sticky top-0 z-10">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <span className="bg-indigo-500 p-1 rounded text-xs select-none shadow-sm">MDR</span>
            <span className="tracking-wide">Agentic Reviewer</span>
          </h1>
          <p className="text-[10px] text-indigo-200 mt-1 uppercase tracking-widest font-medium">Technical Spec v3.0 Framework</p>
        </div>

        <div className="p-4 space-y-6 flex-1">
          {/* Dashboard Module */}
          <section className="bg-slate-50 border border-slate-200 rounded-lg p-3 shadow-inner">
            <div className="flex items-center gap-2 mb-3 text-slate-700">
              <BarChart3 className="w-4 h-4 text-indigo-500" />
              <span className="text-xs font-bold uppercase tracking-wide">Interactive Dashboard</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-white p-2 rounded shadow-sm border border-slate-100">
                <div className="text-[10px] text-slate-500 uppercase">Runs</div>
                <div className="text-lg font-black text-indigo-600">{metrics.runs}</div>
              </div>
              <div className="bg-white p-2 rounded shadow-sm border border-slate-100">
                <div className="text-[10px] text-slate-500 uppercase">Complexity</div>
                <div className="text-lg font-black text-emerald-600">{metrics.complexity}/100</div>
              </div>
              <div className="bg-white p-2 rounded shadow-sm border border-slate-100">
                <div className="text-[10px] text-slate-500 uppercase">Est Tokens</div>
                <div className="text-lg font-black text-sky-600">{metrics.tokens}</div>
              </div>
              <div className="bg-white p-2 rounded shadow-sm border border-slate-100">
                <div className="text-[10px] text-slate-500 uppercase">Last Time</div>
                <div className="text-lg font-black text-rose-600">{metrics.time}s</div>
              </div>
            </div>
          </section>

          {/* Setup Module */}
          <section>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1"><Settings2 className="w-3 h-3"/> 1. Universal Setup & WOW</label>
            <div className="mt-2 space-y-2">
              <select value={model} onChange={e => setModel(e.target.value)} className="w-full text-xs text-slate-700 border border-slate-200 rounded-md p-2 bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50">
                <option value="gemini-3-flash-preview">gemini-3-flash-preview</option>
                <option value="gemini-2.5-pro">gemini-2.5-pro</option>
                <option value="gemini-2.5-flash">gemini-2.5-flash</option>
              </select>
              <select value={lang} onChange={e => setLang(e.target.value)} className="w-full text-xs text-slate-700 border border-slate-200 rounded-md p-2 bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50">
                <option>Traditional Chinese</option>
                <option>English</option>
              </select>
              <div className="pt-2 border-t border-slate-100">
                <div className="text-[10px] text-slate-500 uppercase mb-1">Select After-Effect</div>
                <select value={visualizerType} onChange={e => setVisualizerType(e.target.value as VisualizerType)} className="w-full text-xs text-slate-700 border border-slate-200 rounded-md p-2 bg-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-500/50 font-medium">
                  <option value="none">No Effect</option>
                  <option value="confetti">Particle Explosion (Confetti)</option>
                  <option value="neon">Neon Pulse</option>
                  <option value="liquid">Liquid Morph</option>
                  <option value="matrix">Matrix Rain</option>
                  <option value="radar">Radar Scan</option>
                  <option value="origami">Origami Fold</option>
                </select>
              </div>
            </div>
          </section>

          {/* Data Processing Module */}
          <section>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1"><FileArchive className="w-3 h-3"/> 2. Advanced PDF & Text</label>
            <div className="mt-2 space-y-3">
              <div className="border border-dashed border-slate-300 rounded-lg p-3 bg-white hover:bg-slate-50 transition-colors text-center cursor-pointer relative">
                <input type="file" accept="application/pdf" onChange={handleFileUpload} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                <Upload className="w-5 h-5 mx-auto text-slate-400 mb-1" />
                <div className="text-xs text-slate-600 font-medium">{pdfName || "Upload PDF Document"}</div>
              </div>

              {pdfFile && (
                <div className="bg-indigo-50 p-2 rounded border border-indigo-100">
                  <div className="flex justify-between items-center text-xs mb-2">
                    <span className="font-semibold text-indigo-800">Trim Pages (1-{totalPages})</span>
                  </div>
                  <div className="flex gap-2">
                    <input type="number" min={1} max={pageRange.end} value={pageRange.start} onChange={e => setPageRange({ ...pageRange, start: parseInt(e.target.value) || 1 })} className="w-full text-xs p-1 border rounded" />
                    <span className="text-indigo-400">-</span>
                    <input type="number" min={pageRange.start} max={totalPages} value={pageRange.end} onChange={e => setPageRange({ ...pageRange, end: parseInt(e.target.value) || totalPages })} className="w-full text-xs p-1 border rounded" />
                  </div>
                  <button onClick={handleDownloadTrimmed} className="mt-2 w-full flex justify-center items-center gap-1 text-[10px] bg-white border border-indigo-200 text-indigo-600 py-1 rounded shadow-sm hover:bg-indigo-100">
                    <Download className="w-3 h-3" /> Download Trimmed PDF
                  </button>
                </div>
              )}

               <div className="text-center text-[10px] text-slate-400 uppercase font-bold">— OR PASTE RAW TEXT —</div>

              <textarea 
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                placeholder="Raw text constraints..."
                className="w-full h-20 text-[11px] border border-slate-200 rounded-md p-2 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 resize-none shadow-inner"
              />
            </div>
          </section>

          {/* Execution Box */}
          <section className="bg-emerald-50 border border-emerald-100 p-3 rounded-lg flex flex-col gap-3">
            <div className="flex flex-col">
              <label className="text-[10px] font-bold text-emerald-800 uppercase tracking-wide">Universal Modifier Prompt</label>
              <textarea 
                value={customPrompt}
                onChange={e => setCustomPrompt(e.target.value)}
                placeholder="E.g., Be aggressive in risk finding..."
                className="mt-1 w-full h-12 text-[10px] border border-emerald-200 rounded p-1.5 focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-none" 
              />
            </div>
            
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={isIterative} onChange={e => setIsIterative(e.target.checked)} className="rounded text-emerald-500 focus:ring-emerald-500" />
              <span className="text-[11px] font-bold text-emerald-800 tracking-wide">Keep prompt on previous summary</span>
            </label>

            <button 
              onClick={processEngine}
              disabled={isProcessing}
              className={`w-full py-2.5 rounded-md text-sm font-bold shadow-md transition-all flex items-center justify-center gap-2 ${
                isProcessing ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95 hover:shadow-lg'
              }`}
            >
              {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Activity className="w-4 h-4" />}
              {isProcessing ? 'EXECUTING PIPELINE...' : 'EXECUTE COMPREHENSIVE OUTLINE'}
            </button>
          </section>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 bg-white relative">
        <header className="h-12 border-b border-slate-200 bg-slate-50 px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-bold text-slate-800">Generated Intelligence Document</h2>
            <div className="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded text-[10px] font-bold uppercase tracking-wider">{lang}</div>
          </div>
          <button 
            onClick={() => setIsEditingMd(!isEditingMd)}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 bg-white border border-slate-200 shadow-sm rounded text-slate-700 hover:bg-slate-100"
          >
            {isEditingMd ? <><Eye className="w-3.5 h-3.5"/> Preview Mode</> : <><Edit3 className="w-3.5 h-3.5"/> Edit Markdown</>}
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-8 relative">
          <div className="max-w-4xl mx-auto min-h-full">
             {isEditingMd ? (
               <textarea 
                  value={outputMd}
                  onChange={e => setOutputMd(e.target.value)}
                  className="w-full h-[800px] p-6 text-sm font-mono text-slate-800 bg-slate-50 border border-slate-300 rounded shadow-inner focus:outline-none focus:ring-2 focus:ring-indigo-500"
               />
             ) : (
               <div className="markdown-content bg-white p-10 rounded-xl shadow-[0_0_40px_rgba(0,0,0,0.03)] border border-slate-100 min-h-[600px] transition-all">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {outputMd}
                </ReactMarkdown>
              </div>
             )}
          </div>
        </div>

        {/* Live Terminal Logger */}
        <div className="h-48 bg-slate-950 text-emerald-400 font-mono text-xs overflow-y-auto px-4 py-3 shrink-0 border-t border-slate-800 shadow-[inset_0_4px_20px_rgba(0,0,0,0.5)]">
          {liveLogs.map((log, i) => (
            <div key={i} className="mb-1 opacity-90 hover:opacity-100">{log}</div>
          ))}
          <div ref={logsEndRef} />
        </div>
      </main>

      {/* Right Sidebar - WOW AI Magics */}
      <aside className="w-64 bg-slate-50 border-l border-slate-200 flex flex-col shrink-0 z-10 shadow-lg">
        <div className="p-4 border-b border-slate-200 bg-white">
          <h3 className="text-xs font-bold text-purple-600 uppercase tracking-widest flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> WOW AI Magics (9)
          </h3>
          <p className="text-[10px] text-slate-500 mt-1">Apply strict transformations to the current document state instantly.</p>
        </div>
        <div className="flex-1 p-3 overflow-y-auto space-y-2">
          {MAGICS.map((magic) => {
            const Icon = magic.icon;
            return (
              <button
                key={magic.id}
                onClick={() => applyMagic(magic.label, magic.prompt)}
                disabled={isProcessing}
                className={`w-full group text-left p-3 rounded-lg border border-transparent hover:border-slate-300 bg-white shadow-sm hover:shadow-md transition-all flex items-start gap-3 relative overflow-hidden`}
              >
                <div className={`p-2 rounded bg-slate-50 group-hover:scale-110 transition-transform ${magic.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <div className={`text-xs font-bold text-slate-800 group-hover:${magic.color} transition-colors`}>{magic.label}</div>
                  <div className="text-[9px] text-slate-400 mt-0.5 leading-snug line-clamp-2">{magic.prompt}</div>
                </div>
              </button>
            )
          })}
        </div>
      </aside>
    </div>
  );
}
