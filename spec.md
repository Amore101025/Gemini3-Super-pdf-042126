# Agentic Medical Device Reviewer – Comprehensive Technical Specification v4.0

## 1. Executive Summary

The **Agentic Medical Device Reviewer** is a sophisticated, client-side, Artificial Intelligence-powered web application meticulously engineered to dramatically accelerate the regulatory review workflows typically encountered in FDA 510(k) and TFDA (Taiwan Food and Drug Administration) premarket applications. By unifying advanced document parsing, interactive user experiences, and state-of-the-art Large Language Models (LLMs), the application acts as an autonomous co-pilot for regulatory affairs professionals. 

This version (v4.0) finalizes the transition to a modern React 19 Single Page Application (SPA) utilizing Vite, heavily leaning into browser-native APIs and cutting out backend dependencies to strictly preserve data privacy. All PDF byte manipulation, document rendering, and AI transformations act purely continuously in the client browser memory. This document serves as the exhaustive architectural blueprint, detailing system topology, component interactions, module specifications, state management flows, and the technical mechanisms driving the nine "WOW" AI features and six highly interactive "WOW" visualizations.

---

## 2. System Architecture & Topology

The application relies on a **Serverless Client-Side Architecture**, meaning the client's browser undertakes the entirety of computation, logic parsing, and orchestration. The only external network requests are strictly dispatched to the configured Google Gemini API endpoints.

### 2.1 Core Architectural Pillars
1. **Zero-Backend Data Handling:** Regulatory documents (like 510(k) dossiers) are notoriously sensitive. By utilizing technologies like `pdf-lib` and `pdfjs-dist` natively in the browser via Web Workers, documents are parsed to raw text arrays entirely inside the client's RAM payload. No documents are uploaded to a proprietary server.
2. **Asynchronous Non-Blocking Processing:** Heavy operations, specifically PDF parsing (`pdfjsLib.getDocument`) and Byte Array reconstruction (`trimPDF`), are inherently asynchronous and utilize modern `Promise`-based architecture to prevent blocking the React UI thread.
3. **Decoupled Prompt Orchestration:** The AI generation logic acts as a black box that accepts a standardized context shell. This separates the logic of *gathering context* (from PDFs or text inputs) from the logic of *transforming context* (via the 9 AI Magics).
4. **Reactive Telemetry Loop:** By binding the executing pipeline to React state hooks, the application surfaces the internal AI status directly to the user through pulsing UI indicators, a Live Dashboard, and a scrolling Log Terminal.

### 2.2 Directory Structure
The typical Vite/React environment is scaffolded as follows:
- `src/main.tsx`: Application mounting and StrictMode configuration.
- `src/App.tsx`: The God-component containing the UI shell, state definitions, and LLM API logic.
- `src/components/Visualizers.tsx`: Encapsulated framer-motion components driving the Post-Execution Effects.
- `src/lib/pdfUtils.ts`: Pure, abstracted utility functions handling `ArrayBuffer` creation, PDF-lib splicing, and PDFJS textual extraction.
- `src/index.css`: Tailwind configuration and global Markdown CSS overrides.

---

## 3. Technology Stack & Dependencies

The choice of dependencies reflects a priority on performance, bundle size, and high-fidelity user interactions.

### 3.1 Frontend Framework & Tooling
* **React 19 (`react`, `react-dom`):** Utilizes functional hooks (`useState`, `useEffect`, `useRef`) for reactive DOM interactions. React 19's optimized reconciling guarantees smooth updates even when generating 4000-word outputs dynamically.
* **Vite (`vite`):** Next-generation frontend tooling providing lightning-fast Hot Module Replacement (HMR) and optimized rollup-based production builds.
* **TypeScript (`typescript`):** Enforces strict typing, notably defining the complex configurations required for PDF `ArrayBuffer` manipulations and the `VisualizerType` string unions.
* **Tailwind CSS v4 (`@tailwindcss/vite`):** Utility-first CSS framework enabling rapid, highly customized responsive styling without bloating global stylesheets.

### 3.2 AI & Document Processing
* **Google Gen AI SDK (`@google/genai`):** The modern interface for dynamically calling Gemini endpoints. Specifically, fetching `gemini-3-flash-preview` or `gemini-2.5-pro` using HTTP streaming or block text returns.
* **PDF.js (`pdfjs-dist`):** Mozilla's robust PDF renderer utilized exclusively as a Headless Text Extractor. A dedicated WebWorker handles binary text-coordinate mapping efficiently.
* **PDF-lib (`pdf-lib`):** An independent library capable of modifying PDF binaries in JavaScript. Used strictly for the "Page Splicing/Trimming" function wherein users export sub-sections of their documents.

### 3.3 Visuals, Animations & Formatting
* **Framer Motion (`motion/react`):** A production-ready declarative animation library handling the complex keyframe chaining necessary for the Liquid Morph, Radar Scan, and Neon Pulse visualizations.
* **Canvas Confetti (`canvas-confetti`):** Abstracted logic for physics-based particle rendering without severely tanking CPU limits.
* **React Markdown (`react-markdown` & `remark-gfm`):** Allows immediate rendering of LLM-generated markdown strings into safe, structured HTML. Includes GitHub Flavored Markdown (GFM) support necessary for rendering Markdown Tables perfectly.
* **Lucide React (`lucide-react`):** A clean, scalable SVG icon library used abundantly throughout the UI sidebar.

---

## 4. Core Data & State Management

Managing the flow of massive strings (text extracted from documents) alongside iterative prompts requires highly controlled React State management.

### 4.1 The Detached ArrayBuffer Paradigm (Memory Mitigation)
A critical architectural decision was how to store the PDF Data. Initially, placing the `ArrayBuffer` directly into React state resulted in crashes (`Cannot perform Construct on a detached ArrayBuffer`). Because `pdfjs` optimizes memory by taking "ownership" of the buffer and subsequently neutering it via worker messaging, any attempts to re-read that state failed.
**The Solution:** The State exclusively retains a reference to the native standard browser `File` object (`const [pdfFile, setPdfFile] = useState<File | null>(null)`). 
Whenever the user triggers an extraction or a trim action, the application instantly regenerates a cloned byte array via `await pdfFile.arrayBuffer()` combined with `buffer.slice(0)`. This guarantees memory isolation between the extraction engine and the splicing engine.

### 4.2 State Categories
The application segments its state conceptually into four domains:

1. **Document Identity State:**
   * `pdfFile`: Native OS file reference.
   * `pageRange`: Dictionary (`{start: 1, end: X}`) restricting bounds for extraction.
   * `inputText`: The fallback raw text input when a PDF is not provided.
   
2. **AI Iteration State:**
   * `outputMd`: The core "working copy" of the AI's output. Actively mutated by the user via the Edit Mode, or appended upon by Magics.
   * `isIterative`: Boolean flag declaring whether the *next* agent action should incorporate `outputMd` as its historical context block.
   
3. **Telemetry & Dashboard State:**
   * `metrics`: Object containing `runs`, `tokens`, `complexity`, and `time`. Updates post-execution and forces re-renders of the top-left tracking dashboard.
   
4. **Visual Execution State:**
   * `isProcessing`: System-wide UI lockout. Disables all buttons during an async LLM fetch.
   * `isWowActive`: Triggers the temporary mounting of the Framer Motion components via `AnimatePresence`.

---

## 5. The Document Extraction & Trimming Engine

The application does not send PDFs directly to Gemini's multi-modal endpoint (which can introduce latency, image-based token cost inflation, and inconsistent extraction). Instead, it implements a highly deterministic extraction phase.

### 5.1 Native PDF Trimming
When the user defines a page constraint (e.g., Pages 4 through 8) and selects "Download Trimmed PDF", `pdfUtils.ts` executes a surgical binary operation:
1. Instantiates a `PDFDocument.load()` sequence from the raw buffer clone.
2. Generates an array of target indices mapping to the UI configuration.
3. Invokes `newPdf.copyPages()` to extract the exact byte-structures of those pages.
4. Serializes the new document via `newPdf.save()` into a `Uint8Array`.
5. Prompts the browser to artificially download a `Blob` containing the `application/pdf` MIME type without ever touching a server network.

### 5.2 Deterministic Text Splicing
When executing the AI, the application invokes `extractTextFromPDF`.
The WebWorker loops specifically through the designated `startPage` and `endPage`. Using `page.getTextContent()`, it iterates over positional string elements, concatenating them with a hardcoded `[Page X]` marker. This is crucial because it allows the LLM to inherently understand pagination and spatial reference points when generating its summary.

---

## 6. Comprehensive Summary Engine & LLM Orchestration

The application utilizes dynamic prompt orchestration to enforce strict output structures regardless of the input data chaotic nature. 

### 6.1 Strict Instruction Architecture
The base LLM prompt strings are procedurally assembled. They contain:
- **Language Overrides:** Dynamically injected `${lang}` constraint ensuring outputs are perfectly localized to English or Traditional Chinese.
- **Length Constraint Enforcement:** "MUST strictly be between 3000 to 4000 words. Expand heavily..." ensuring the model bypasses generic summarization in favor of deep-dive analysis.
- **Data Validation Directives:** Exact integers are utilized ("Exactly 5 Markdown tables", "EXACTLY 20 key entities", "EXACTLY 20 comprehensive follow-up questions"). This strict numeric constraint aligns the LLM's attention mechanism to enforce list sizes predictably.
- **Iterative Merging:** If the `isIterative` flag is true, a `--- PREVIOUS SUMMARY TO REFINE & KEEP ---` block structurally prefixes the current context.

### 6.2 Token Calculation & Complexity Estimation
Due to the lack of real-time token telemetry in standard HTTP streaming endpoints (often masked in generic SDK outputs), the application derives an algorithmic estimate for the Interactive Dashboard:
- *Tokens Estimated:* `Math.floor(text.length / 3)`. (Approximating standard English/CJK token density multipliers).
- *Complexity Score:* Derived algorithmically via `text.length / 100`, bounded tightly between 10 and 100, signifying the depth/density of the resulting Markdown.

---

## 7. The 9 "WOW" AI Magics Subsystem

The application allows modular sub-prompts to modify the existing `outputMd` buffer directly. 

### Core Magics (1 - 6)
1. **AI Magic Reorganization:** Reparses the document payload into hierarchical regulatory ISO classifications.
2. **AI Action Items:** Parses imperative clauses ("must", "should submit", "required") into a structured Owners/Priority checklist table.
3. **AI Keywords:** Targets recognized MDR/TFDA terminologies and applies bolding syntax `**`.
4. **Executive Summary:** Compresses the 4000-word block into an abbreviated C-suite friendly bulleted array.
5. **AI Glossary:** Identifies jargon explicitly not found in layman text and builds an aggregate translation dictionary.
6. **AI Format Polisher:** Clears broken line-breaks, nested bullet point failures resulting from PDF extraction, and standardizes spacing.

### Advanced Magics (7 - 9)
7. **Compliance Matrix Builder:** Structurally attempts to map identified claims into formal clauses mapping to globally recognized QMS standards (e.g., ISO 13485:2016).
8. **Risk Simulator:** Evaluates stated device specifications against biological, biomechanical, or software failure modes and artificially generates expected audit objections.
9. **Contradiction Detector:** An agentic hallucination-checker. It is instructed to look inward exclusively, analyzing metrics (e.g., comparing a stated weight of 3.5kg on page 2 vs a stated weight of 4.1kg on page 9) and surfacing discrepancies.

---

## 8. WOW UI, Animations, & Live Logging

The "WOW" directive necessitates an interface that feels highly organic, technologically advanced, and intensely responsive.

### 8.1 The Visualizer Engine (`Visualizers.tsx`)
Rather than relying on basic CSS transitions, the application employs a robust `VisualizerType` union managing a localized `framer-motion` environment. These overlays span the main content space using `mix-blend-color-dodge` and absolute positioning.
*   **Neon Pulse:** Animates the `box-shadow` property intensely across cyan hues.
*   **Liquid Morph:** Modifies the `borderRadius` parameter dynamically to simulate amorphous blob transitions, mapping to a background gradient.
*   **Matrix Rain:** Utilizes a highly optimized HTML5 `<canvas>` hook to render falling hexadecimal character streams at 33ms execution intervals.
*   **Origami Fold:** Leverages `rotateX` and `perspective` CSS properties dynamically to visually "unfold" the finalized AI document.
*   **Confetti:** Leverages physics-based canvas drawing via `canvas-confetti`.

### 8.2 Interactive Indicator & Logging Terminal
At the bottom of the active workspace rests a sticky container tracking API states.
*   **Indicator:** An SVG utilizing continuous looping `animate-spin` and `animate-ping` styles to represent "Thinking". 
*   **Reactive Logs:** A bounded array of strings `liveLogs` maps sequential steps (`> Extracting text`, `> Formatting prompts`). A specialized `useEffect` utilizing `logsEndRef.current.scrollIntoView()` seamlessly pushes the terminal downwards mimicking Unix stdout pipelines.

---

## 9. Security, Stability & Future Optimization Context

### 9.1 Environmental Secret Management
The application strictly enforces `process.env.GEMINI_API_KEY` replacement natively via Vite's `define` configuration. By abstracting the key injection to the hosting layer (AI Studio Container), the codebase remains pristine and untainted by hardcoded credentials, preventing malicious GitHub exposure.

### 9.2 Rate Limitation Handling
The client relies entirely on Google's endpoint stability. Standard integration uses synchronous timeouts (a localized 2-second delay following state transitions) to prevent rapid-fire clicks causing accidental HTTP 429 "Too Many Requests" errors. However, edge-case network drops are gracefully caught into the `liveLogs` container as visible `> ERROR` logs rather than crashing the React DOM Tree entirely.

### 9.3 React Component Separation Paths
At current optimization, `App.tsx` contains roughly 450 lines of integrated logic. In future horizontal scaling iterations, separating the `Sidebar`, `Main Content Editor`, and `Magic Panels` into respective functional `.tsx` modules (communicating via a React Context Provider stringing `outputMd` to the components) will drastically alleviate DOM re-rendering weight, ensuring smoother CSS framerate transitions alongside the Markdown Engine.

---

## 10. Twenty (20) Comprehensive Follow-Up Questions

To ensure continuous improvement, architectural sanity, and feature preparedness, here are 20 highly comprehensive follow-up technical questions guiding the project's next iteration:

1. **Memory Ceiling Mitigation:** Browsers heavily throttle JavaScript tabs holding massive memory blocks. If a user uploads an 800-page high-resolution PDF resulting in a monolithic ArrayBuffer clone, how should we implement WebAssembly chunking to prevent an immediate "Out of Memory" Chrome crash?
2. **Text Chunking for Token Limits:** As `gemini-3-flash-preview` has extensive but finite context windows, what explicit chunk-and-map strategy (e.g., processing Pages 1-50, then 51-100, then reconciling) should be deployed for documents exceeding 150,000 tokens?
3. **Vector Database vs Native Search:** Should the internal "Compliance Matrix Builder" magic be augmented with an optional lightweight IndexedDB vector store utilizing in-browser embeddings to search against external FDA databases directly?
4. **Structured JSON Validation:** Currently, the strict outputs (5 tables, 20 entities) rely solely on the LLM adhering to prompt phrasing. Should we implement `@google/genai`'s native structured JSON Schema enforcement to computationally guarantee the array lengths before rendering them into Markdown?
5. **Partial Document Parsing:** If a user only selects "Pages 3 to 4", but the document's table of contents or glossary lives on Pages 1 and 2, how can we gracefully provide the LLM with the overall contextual awareness without feeding it the entire raw text?
6. **Streaming Implementation:** The application currently awaits the entire 4,000-word response block before yielding `outputMd`. Should this be transitioned to a Server-Sent Events (SSE) streaming API approach to visibly render words live exactly as they return over the network?
7. **Export Mechanisms:** Users can trim PDFs, but what library (e.g., `docx`, `jspdf`) should be integrated to allow users to export the heavily generated AI Markdown into perfectly formatted Microsoft Word files?
8. **Markdown Editor Synchronization:** In dual "Edit/Preview" mode, altering raw Markdown requires specialized cursor-tracking techniques if we intend to scroll the Preview pane synchronously alongside the Edit pane. Which React synchronization library best achieves this?
9. **Granular Highlighting Execution:** Should users have the capability to highlight explicitly a single paragraph in the Markdown output and trigger an "AI Magic" *only* on that specific text span, rather than rerunning the magic across the entire 4,000-word context?
10. **State Persistence:** Currently, a browser refresh obliterates `outputMd` and `liveLogs`. Should we implement `localStorage` or `sessionStorage` hydration hooks to ensure no progress is lost in case of an accidental tab closure?
11. **OCR Capabilities for Scanned Images:** `pdfjs-dist` primarily parses digital text layers. If a user uploads a scanned regulatory dossier (pure images), what explicit OCR package (like `tesseract.js`) should be introduced into the WebWorker pipeline?
12. **Custom API Key Injection:** Should the UI sidebar be expanded to feature a secure settings modal wherein Enterprise users can provide their personal API keys, effectively bypassing the server's default configuration?
13. **Model Versioning Resilience:** If `gemini-3-flash-preview` is deprecated in favor of a newer iteration, how can the `agents.yaml` or application structure pull live model catalogs dynamically rather than relying on hardcoded `<option>` tags?
14. **Theme Configuration:** To maintain readability of massive regulatory reports, should tailwind classes be refactored utilizing Dark Mode classes (`dark:bg-slate-900`) enabling a fully comprehensive nighttime reading experience?
15. **Context History Limit:** When users aggressively utilize "Keep Prompt on Previous Summary", the context inevitably burgeons until breaking token limits. Should an automatic truncation algorithm be introduced that summarize previous conversational turns?
16. **Telemetry Analytics Persistence:** The Interactive Dashboard currently persists only within the active DOM session. Should these telemetry events (Runs, Complexities) be piped to a lightweight analytics service to actively measure user productivity?
17. **Multilingual Interface UI:** While the AI output can toggle between English and Traditional Chinese, the application UI itself is hardcoded English. Should a robust i18n wrapping library be implemented to localize sidebar buttons and indicators?
18. **PDF Render Annotations:** Does the current `newPdf.copyPages()` method retain potentially crucial user-added sticky notes, highlights, and annotations from the original PDF layer, or do these need specific boolean flags applied?
19. **Cost Analysis Indicator:** Instead of purely displaying "Tokens", should the dashboard actively calculate the real-world USD cost of the execution block to help management govern application API overhead limits?
20. **Security Sandbox Restrictions:** When rendering aggressive arbitrary Markdown tables synthesized by the LLM, what explicit HTML sanitization plugins (like `rehype-sanitize`) should be strictly enforced to prevent Cross-Site Scripting (XSS) injection vectors?
