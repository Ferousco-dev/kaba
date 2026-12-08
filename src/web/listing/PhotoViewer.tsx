import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/Icon.tsx";
import { close } from "../ui/icons.ts";

type PhotoViewerProps = { src: string; onClose: () => void };

/** The full photo over everything, so you can see the place properly. */
export function PhotoViewer({ src, onClose }: PhotoViewerProps) {
  const [failed, setFailed] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeRef.current();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label="Full photo">
      <button ref={closeButton} type="button" className="icon-button viewer-close" onClick={onClose} aria-label="Close photo">
        <Icon icon={close} />
      </button>
      {failed ? (
        <p className="viewer-error">This photo isn't available anymore.</p>
      ) : (
        <img className="viewer-img" src={src} alt="The place, full size" decoding="async" onError={() => setFailed(true)} />
      )}
    </div>
  );
}
