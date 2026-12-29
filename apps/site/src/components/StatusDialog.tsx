import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link } from "@/lib/router";
import { ArrowUpRight, CloseIcon } from "./Icons";
import { Wordmark } from "./Wordmark";

type StatusTopic = {
  eyebrow?: string;
  title: string;
  body: string;
  note?: string;
};

type StatusContextValue = {
  openStatus: (topic: StatusTopic) => void;
};

const StatusContext = createContext<StatusContextValue | null>(null);

export function useStatusDialog(): StatusContextValue {
  const ctx = useContext(StatusContext);
  if (!ctx) {
    throw new Error("useStatusDialog must be used inside StatusDialogProvider");
  }
  return ctx;
}

export const STATUS_TOPICS = {
  getReferenzo: {
    eyebrow: "Desktop application",
    title: "Referenzo is in active development.",
    body: "Public desktop builds are not available yet. The workspace preview shows the direction of the product — structure, persistent context, MCP connectivity and controlled changes.",
    note: "Platform availability · Windows, macOS and Linux are planned. No download links are published until verified builds exist.",
  },
  documentation: {
    eyebrow: "Documentation",
    title: "This documentation area is being expanded.",
    body: "The public docs cover verified current contracts and clearly labeled planned concepts. Anything not implemented is marked as design contract or not available.",
    note: "No SDK, unverified API, or invented workflow is presented as shipped.",
  },
  pricing: {
    eyebrow: "Pricing",
    title: "Plans are not finalised.",
    body: "Referenzo's pricing and entitlements are still being decided. We won't publish placeholder tiers or limits that aren't real.",
    note: "Check back when the first public release is announced.",
  },
  account: {
    eyebrow: "Account",
    title: "Accounts open with the public release.",
    body: "Registration and public sign-in are not part of this preview. The account experience is being built alongside the desktop application.",
    note: "No external sign-in providers are advertised before they are implemented.",
  },
  page: {
    eyebrow: "This page",
    title: "This page isn't public yet.",
    body: "This destination is planned, but it does not have a real public page in this preview. Primary product, docs, pricing, download and sign-in pages are available.",
    note: "No fake route or placeholder content is published here.",
  },
  contact: {
    eyebrow: "Contact",
    title: "Contact channels are being set up.",
    body: "We're not publishing a contact address or social handles until they are monitored and official.",
    note: "No newsletter or waitlist is collecting emails yet.",
  },
} as const satisfies Record<string, StatusTopic>;

export type StatusTopicKey = keyof typeof STATUS_TOPICS;

export function StatusDialogProvider({ children }: { children: ReactNode }) {
  const [topic, setTopic] = useState<StatusTopic | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const openStatus = useCallback((next: StatusTopic) => {
    setTopic(next);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (topic) {
      if (!dialog.open) {
        dialog.showModal();
        document.documentElement.classList.add("dialog-open");
      }
    } else if (dialog.open) {
      dialog.close();
      document.documentElement.classList.remove("dialog-open");
    }
  }, [topic]);

  const close = useCallback(() => setTopic(null), []);

  return (
    <StatusContext.Provider value={{ openStatus }}>
      {children}
      <dialog
        ref={dialogRef}
        className="status-dialog"
        aria-labelledby="status-dialog-title"
        aria-describedby="status-dialog-body"
        onClose={() => {
          document.documentElement.classList.remove("dialog-open");
          setTopic(null);
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) close();
        }}
      >
        {topic ? (
          <div className="status-dialog__card">
            <div className="status-dialog__top">
              <Wordmark markSize={22} />
              <button
                type="button"
                className="status-dialog__close"
                onClick={close}
                aria-label="Close dialog"
              >
                <CloseIcon />
              </button>
            </div>
            <div className="status-dialog__body">
              <p className="mono-label status-dialog__eyebrow">
                <span className="status-dot" aria-hidden="true" />
                {topic.eyebrow ?? "Release status"} · In development
              </p>
              <h2 id="status-dialog-title" className="status-dialog__title">
                {topic.title}
              </h2>
              <p id="status-dialog-body" className="status-dialog__text">
                {topic.body}
              </p>
              {topic.note ? <p className="status-dialog__note">{topic.note}</p> : null}
            </div>
            <div className="status-dialog__foot">
              <button type="button" className="btn btn--ink" onClick={close}>
                Close
              </button>
              <Link to="/product" className="text-link" onClick={close}>
                Explore the product
                <ArrowUpRight width={16} height={16} />
              </Link>
            </div>
          </div>
        ) : null}
      </dialog>
    </StatusContext.Provider>
  );
}
