import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import workerSrc from 'pdfjs-dist/build/pdf.worker.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

export async function getPdfPageCount(fileBuffer: ArrayBuffer): Promise<number> {
  const pdf = await pdfjsLib.getDocument({ data: fileBuffer }).promise;
  return pdf.numPages;
}

export async function extractTextFromPDF(fileBuffer: ArrayBuffer, startPage: number, endPage: number): Promise<string> {
    const pdf = await pdfjsLib.getDocument({ data: fileBuffer }).promise;
    let fullText = '';
    const totalPages = pdf.numPages;
    const start = Math.max(1, startPage);
    const end = Math.min(totalPages, endPage);

    for (let i = start; i <= end; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map((item: any) => item.str).join(' ');
        fullText += `[Page ${i}]\n${pageText}\n\n`;
    }
    return fullText;
}

export async function trimPDF(fileBuffer: ArrayBuffer, startPage: number, endPage: number): Promise<Uint8Array> {
    const originalPdf = await PDFDocument.load(fileBuffer);
    const newPdf = await PDFDocument.create();
    const totalPages = originalPdf.getPageCount();
    
    const start = Math.max(1, startPage);
    const end = Math.min(totalPages, endPage);
    
    const indices = [];
    for (let i = start - 1; i < end; i++) {
        indices.push(i);
    }
    
    const copiedPages = await newPdf.copyPages(originalPdf, indices);
    copiedPages.forEach((page) => newPdf.addPage(page));
    
    return await newPdf.save();
}
