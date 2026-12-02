"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useLocale } from "../../shared/i18n/LocaleProvider";

export function WorkspaceDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  return <dialog ref={dialog} className="work-dialog" aria-labelledby={titleId} data-lenis-prevent
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="work-stack">
      <header className="work-dialog-header">
        <h2 id={titleId}>{title}</h2>
        <button className="work-button secondary" type="button" onClick={onClose}>{t("Close")}</button>
      </header>
      {children}
    </div>
  </dialog>;
}
