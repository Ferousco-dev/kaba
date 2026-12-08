import { useState } from "react";
import type { PublicListing } from "../../shared/api.ts";
import { navigationLinks } from "../../shared/navigation.ts";
import { photoUrl } from "../api.ts";
import { Icon } from "../ui/Icon.tsx";
import { clock, navigate, share } from "../ui/icons.ts";
import { Sheet } from "../ui/Sheet.tsx";
import { PhotoViewer } from "./PhotoViewer.tsx";
import { addedAgo, timeLeft } from "./time.ts";

type ListingSheetProps = { listing: PublicListing; serverNow: number; onClose: () => void };


export function ListingSheet({ listing, serverNow, onClose }: ListingSheetProps) {
  const [viewing, setViewing] = useState(false);
  const [shared, setShared] = useState<string | null>(null);
  const left = timeLeft(listing.expiresAt, serverNow);
  const links = navigationLinks(listing.latitude, listing.longitude);

  const shareLink = async () => {
    const url = `${location.origin}/p/${encodeURIComponent(listing.token)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: listing.note ?? "Rice dey share for OAU convo", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShared("Link copied.");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setShared("Couldn't copy. Try again.");
    }
  };

  if (!left) {
    return (
      <Sheet title="This place has expired" onClose={onClose}>
        <p className="listing-gone">Places only stay up for an hour. Add a fresh one if it's still there.</p>
        <button type="button" className="button button--secondary" onClick={onClose}>
          Close
        </button>
      </Sheet>
    );
  }

  return (
    <Sheet title="Place" hideTitle onClose={onClose} className="listing-sheet">
      {listing.hasPhoto && (
        <button type="button" className="listing-photo" onClick={() => setViewing(true)} aria-label="See the full photo">
          <img src={photoUrl(listing.token, "thumb")} alt="" loading="lazy" decoding="async" />
        </button>
      )}

      {listing.note ? <p className="listing-note">{listing.note}</p> : <p className="listing-note listing-note--empty">No note on this one.</p>}

      <p className="listing-meta">
        <Icon icon={clock} size={16} />
        <span>{addedAgo(listing.createdAt, serverNow)}</span>
        <span className="listing-meta-dot" aria-hidden="true" />
        <span>{left}</span>
      </p>

      <div className="listing-actions">
        <span className="field-label">Check on map</span>
        {links.map((link, index) => (
          <a
            key={link.app}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`button ${index === 0 ? "button--primary" : "button--secondary"}`}
          >
            <Icon icon={navigate} size={20} />
            {link.label}
          </a>
        ))}
        <button type="button" className="button button--ghost" onClick={shareLink}>
          <Icon icon={share} size={20} />
          Share this place
        </button>
        {shared && (
          <p className="listing-shared" role="status">
            {shared}
          </p>
        )}
      </div>

      {viewing && <PhotoViewer src={photoUrl(listing.token, "full")} onClose={() => setViewing(false)} />}
    </Sheet>
  );
}
