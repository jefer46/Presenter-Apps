import { useEffect, type ReactNode } from "react";
import { t } from "../lib/i18n";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/** Kerangka dialog: Esc atau klik di luar menutup. */
export function Modal({ title, onClose, children, footer, className }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${className ?? ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="panel__header">
          <h2>{title}</h2>
          <button type="button" onClick={onClose}>
            {t("Tutup")}
          </button>
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__footer">{footer}</footer>}
      </div>
    </div>
  );
}
