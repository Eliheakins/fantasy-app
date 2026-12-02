import { Link, useLocation } from "react-router";
import { navSearch } from "@/components/layout/navLinks";
import { compactLinkClass } from "@/components/ui/styles";
import { statIdsFor } from "@/lib/statLink";
import { cn } from "@/lib/utils";

/** `text` is the visible words when they are not the name; the hidden hint then names the player. `showPosition` adds
 * the position in muted small type after the name (a table's player cell). */
type Props = { gsisId: string | null; name: string; position: string; text?: string; showPosition?: boolean };

/** A player's name as a link to their page (keeping league, team and week); plain text where there is no page (no id, K, DEF). */
export function PlayerLink({ gsisId, name, position, text, showPosition = false }: Props) {
  const { search, pathname } = useLocation();
  const pos = showPosition && (
    <>
      {" "}
      <span className="text-caption font-normal text-muted">{position}</span>
    </>
  );
  if (!gsisId || statIdsFor(position) === null) {
    return (
      <>
        {text ?? name}
        {pos}
      </>
    );
  }
  return (
    <>
      <Link
        to={{ pathname: `/players/${encodeURIComponent(gsisId)}`, search: navSearch("/players/:gsisId", search, pathname) }}
        className={cn(compactLinkClass, "text-left decoration-line underline-offset-4 hover:decoration-ink")}
      >
        <span>
          {text ?? name}
          {text && " "}
          {text && <span className="sr-only">for {name}</span>}
        </span>
      </Link>
      {pos}
    </>
  );
}
