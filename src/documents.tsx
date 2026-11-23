import { useEffect, useRef, useState } from "react";
import * as a from "./assets/index";
import { docFilesFor, fileSize, usePdf } from "./pdf";
import { useFilePerson } from "./chrome";
import { Icon, Segmented } from "./ui";
import { DOCUMENTS, useWorkflow } from "./workflow";

const PAGES = [a.docPage1, a.docPage2, a.docPage1, a.docPage2, a.docPage1, a.docPage2];

/* The document rail can be folded away with the toggle next to the step heading (DocHeading); shared by every rail. */
let railOpen = true;
const railListeners = new Set<() => void>();
export function toggleDocumentRail() {
  railOpen = !railOpen;
  railListeners.forEach((l) => l());
}
export function useDocumentRailOpen() {
  const [open, setOpen] = useState(railOpen);
  useEffect(() => {
    const l = () => setOpen(railOpen);
    railListeners.add(l);
    l();
    return () => {
      railListeners.delete(l);
    };
  }, []);
  return open;
}

export function DocumentRail({ title }: { title: string }) {
  const { activeDoc, setActiveDoc } = useWorkflow();
  const open = useDocumentRailOpen();

  return (
    <aside className={open ? "doc-rail" : "doc-rail collapsed"} aria-hidden={!open}>
      <div className="doc-rail-head">
        <span className="stack-icon" style={{ width: 42, height: 42 }}>
          <img src={a.docBadgeBg} alt="" width={42} height={42} />
          <img src={a.docWhite} alt="" width={16} height={21} style={{ left: 13, top: 11 }} />
        </span>
        <p>
          <strong>{title}</strong>
          <small>{DOCUMENTS.length} Dokumente</small>
        </p>
      </div>
      <ul className="doc-list">
        {DOCUMENTS.map((doc, index) => (
          <li key={doc}>
            <button
              type="button"
              className={`doc-item${index === activeDoc ? " active" : ""}`}
              onClick={() => setActiveDoc(index)}
            >
              <Icon src={a.docList} size={14} />
              {doc}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function ViewerBar({
  fileName,
  size = "12,22 KB",
  zoom = 100,
  onZoom,
}: {
  fileName: string;
  size?: string;
  zoom?: number;
  onZoom?: (next: number) => void;
}) {
  return (
    <header className="pdf-bar">
      <p className="pdf-file">
        {fileName ? (
          <>
            <strong>{fileName}</strong>
            <small>PDF · {size}</small>
          </>
        ) : null}
      </p>
      <div className="pdf-zoom">
        <button type="button" aria-label="Verkleinern" disabled={zoom <= 50} onClick={() => onZoom?.(Math.max(50, zoom - 10))}>
          <Icon src={a.zoomOut} size={14} />
        </button>
        <span>{zoom}%</span>
        <button type="button" aria-label="Vergrößern" disabled={zoom >= 200} onClick={() => onZoom?.(Math.min(200, zoom + 10))}>
          <Icon src={a.zoomIn} size={14} />
        </button>
      </div>
      <button type="button" className="pdf-action">
        <Icon src={a.eye} size={16} />
        Vorschau
      </button>
      <button type="button" className="pdf-action">
        Weitere Aktionen
        <Icon src={a.chevronDown} size={14} />
      </button>
      <button type="button" className="pdf-round" aria-label="Suchen">
        <Icon src={a.magnifier} size={16} />
      </button>
    </header>
  );
}

/**
 * The selected document of the rail, rendered from its PDF (public/docs) with pdf.js: the thumbnails are its
 * pages and jump to them, zoom scales the pages. Until a PDF is there, the placeholder pages show.
 */
export function PdfViewer({
  fileName,
  signature,
}: {
  fileName?: string;
  signature?: string | null;
}) {
  const { activeDoc, docsApproval } = useWorkflow();
  // Until step 5 (Dokumentenfreigabe) is granted, every page carries a big "MUSTER" watermark.
  const muster = docsApproval !== "granted";
  /* The bar names the document that is currently selected in the rail. */
  const title = fileName ?? DOCUMENTS[activeDoc] ?? DOCUMENTS[0];
  // Unternehmen get the company Maklervereinbarung and Vollmachten; SEPA is the same.
  const files = docFilesFor(useFilePerson().isCompany);
  const { pdf, loading } = usePdf(files[activeDoc] ?? files[0]);
  const pages = pdf?.pages ?? (loading ? [] : PAGES.slice(0, 2));
  const [zoom, setZoom] = useState(100);
  const [current, setCurrent] = useState(0);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);

  function goTo(index: number) {
    setCurrent(index);
    // Scroll only the pages column (scrollIntoView would also move the window and the header).
    const page = pageRefs.current[index];
    const column = page?.parentElement;
    if (page && column) {
      const top = page.getBoundingClientRect().top - column.getBoundingClientRect().top + column.scrollTop;
      column.scrollTo({ top, behavior: "smooth" });
    }
  }

  return (
    <div className="pdf-frame">
      <ViewerBar fileName={title} size={pdf ? fileSize(pdf.bytes) : undefined} zoom={zoom} onZoom={setZoom} />
      <div className="pdf-body">
        <div className="pdf-thumbs">
          {pages.map((page, index) => (
            <button
              key={index}
              type="button"
              className={`pdf-thumb${index === current ? " active" : ""}${muster ? " muster" : ""}`}
              aria-label={`Seite ${index + 1}`}
              onClick={() => goTo(index)}
            >
              <img src={page} alt="" />
              <span>{index + 1}</span>
            </button>
          ))}
        </div>
        <div className="pdf-pages">
          {loading ? <p className="pdf-loading">Dokument wird geladen …</p> : null}
          {pages.map((page, index) => (
            <div
              className={muster ? "pdf-page muster" : "pdf-page"}
              key={index}
              ref={(node) => {
                pageRefs.current[index] = node;
              }}
              style={{ width: `${zoom}%` }}
            >
              <img src={page} alt={`Seite ${index + 1}`} />
              {signature && index === pages.length - 1 ? (
                <img className="pdf-page-signature" src={signature} alt="Unterschrift" />
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Nothing has been uploaded yet, so the bar carries no document name. */
export function PdfEmptyViewer({ fileName = "" }: { fileName?: string }) {
  return (
    <div className="pdf-frame">
      <ViewerBar fileName={fileName} />
      <div className="pdf-empty">
        <span className="pdf-empty-art">
          <Icon src={a.docList} size={34} />
        </span>
        <strong>Dokumenten vorschau</strong>
        <span>Sobald ein Dokument hochgeladen wurde, wird es hier angezeigt.</span>
      </div>
    </div>
  );
}

/** Right-hand panel of the Signaturen step: original / signed switch above the viewer. */
export function SignedDocumentPanel() {
  const { previewTab, setPreviewTab, signMode, signFile, signature } = useWorkflow();
  /**
   * "Original Dokument" always shows what step 5 released. The signed tab has
   * nothing to show on the upload path until a file arrives, while the digital
   * path signs those same documents, so they are already there.
   */
  const showViewer =
    previewTab === "original" || signMode === "digital" || Boolean(signFile);

  return (
    <section className="doc-viewer">
      <Segmented
        className="preview-switch"
        value={previewTab}
        onChange={setPreviewTab}
        options={[
          { id: "original", label: "Original Dokument" },
          { id: "signed", label: "Unterzeichnetes Dokument" },
        ]}
      />
      {showViewer ? (
        <PdfViewer
          signature={previewTab === "signed" && signMode === "digital" ? signature : null}
        />
      ) : (
        <PdfEmptyViewer />
      )}
    </section>
  );
}

export function PdfModal() {
  const { pdfOpen, setPdfOpen } = useWorkflow();
  if (!pdfOpen) return null;

  return (
    <div className="pdf-modal" role="dialog" aria-label="PDF Vorschau">
      <button type="button" className="pdf-modal-scrim" aria-label="Schließen" onClick={() => setPdfOpen(false)} />
      <div className="pdf-modal-body">
        <button type="button" className="pdf-modal-close" aria-label="Schließen" onClick={() => setPdfOpen(false)}>
          <img src={a.iconCloseDark} alt="" width={18} height={18} />
        </button>
        <PdfViewer />
      </div>
    </div>
  );
}
