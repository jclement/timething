/**
 * Export — PDF download for the dashboard.
 *
 * Renders a real vector PDF in the browser with @react-pdf/renderer
 * (lazy-loaded) and downloads it: proper text, color-coded rows,
 * landscape letter. Nothing is sent to the server.
 */

import type { Settings } from "./storage";

interface ExportArgs {
  settings: Settings;
  referenceDate: string;
  range: [number, number];
  /** Hostname to stamp in the PDF footer. Defaults to `window.location.host`. */
  origin?: string;
}

/**
 * A generated PDF, still held in memory as a blob URL. Returned so the UI
 * can offer a click-to-download link: the automatic download starts after
 * an async render, outside the user's click, and Chrome silently drops it
 * when the site's "automatic downloads" permission is blocked. The caller
 * owns `url` and must revoke it with URL.revokeObjectURL when done.
 */
export interface PdfFile {
  url: string;
  filename: string;
}

/**
 * Build the PDF, start a download, and return
 * the file for a fallback link. Null when the page is reloading to pick
 * up a newer deploy instead.
 */
export async function exportPdf(args: ExportArgs): Promise<PdfFile | null> {
  const withOrigin: ExportArgs = {
    ...args,
    origin: args.origin ?? window.location.host,
  };
  return clientPdf(withOrigin);
}

async function clientPdf(args: ExportArgs): Promise<PdfFile | null> {
  // Lazy-loaded — @react-pdf/renderer is ~500kb gzipped. We don't want
  // to pay that cost until the user actually clicks Export.
  let pdf: typeof import("@react-pdf/renderer").pdf;
  let TimethingPdf: typeof import("../pdf/TimethingPdf").TimethingPdf;
  try {
    [{ pdf }, { TimethingPdf }] = await Promise.all([
      import("@react-pdf/renderer"),
      import("../pdf/TimethingPdf"),
    ]);
  } catch (err) {
    if (isChunkLoadError(err)) {
      // The chunk was almost certainly replaced by a newer deploy since
      // this page loaded. Reload to pick up the fresh manifest.
      window.location.reload();
      return null;
    }
    throw err;
  }
  const blob = await pdf(<TimethingPdf {...args} />).toBlob();
  return downloadBlob(blob, filename());
}

function isChunkLoadError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  // Chrome/Safari/Firefox all surface dynamic-import failures as TypeError
  // with a message containing either "dynamically imported" or
  // "Failed to fetch". Catching either covers the stale-deploy case.
  return (
    /dynamically imported/i.test(err.message) ||
    /Failed to fetch/i.test(err.message) ||
    /Importing a module script failed/i.test(err.message)
  );
}

/** Start a download of `blob` and return it for the fallback link. */
function downloadBlob(blob: Blob, name: string): PdfFile {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return { url, filename: name };
}

function filename(): string {
  return `timething-${new Date().toISOString().slice(0, 10)}.pdf`;
}
