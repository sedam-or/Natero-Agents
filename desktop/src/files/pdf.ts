/// <reference types="vite/client" />
import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
export const { TextLayer } = pdfjs;

/** PDF scripts, forms and remote parts stay off: the file is only drawn. */
export async function openPdf(url: string): Promise<PDFDocumentProxy> {
  return pdfjs.getDocument({ url, enableXfa: false, useWasm: false, stopAtErrors: false }).promise;
}

export function pdfError(err: unknown): string {
  const name = (err as { name?: string })?.name;
  if (name === 'PasswordException') return 'This PDF is protected with a password. Save a copy without the password and attach that.';
  if (name === 'InvalidPDFException') return 'This PDF is damaged and cannot be opened.';
  return `This PDF could not be opened: ${(err as Error)?.message || String(err)}`;
}

export async function pageText(doc: PDFDocumentProxy, number: number): Promise<string> {
  const page = await doc.getPage(number);
  const content = await page.getTextContent();
  let out = '';
  for (const item of content.items) {
    if (!('str' in item)) continue;
    out += item.str + (item.hasEOL ? '\n' : '');
  }
  return out.trim();
}
