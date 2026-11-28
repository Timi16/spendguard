// The panel money moves happen in. A native dialog, so focus stays inside it,
// Escape closes it, and focus goes back where it was afterwards.

import { useEffect, useRef, type ReactNode } from "react";

import { Icon } from "./Icon";

export function Sheet({ label, onClose, locked = false, children }: { label: string; onClose: () => void; /** No closing by clicking outside, e.g. while a wallet is asking. */ locked?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="flow"
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="flowin" role="presentation" onMouseDown={(e) => !locked && e.target === e.currentTarget && onClose()}>
        <div className="sheet">
          <button type="button" className="sheet-x" aria-label="Close" onClick={onClose}>
            <Icon name="x" size={18} />
          </button>
          {children}
        </div>
      </div>
    </dialog>
  );
}
