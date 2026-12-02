import { ApiBoundary } from "@/components/ApiBoundary";
import { ExternalLink } from "@/components/ExternalLink";
import { Section } from "@/components/Section";
import { chipClass } from "@/components/ui/styles";
import type { ActionRow } from "@/lib/digestTypes";
import { actionGain, actionSentence, actionShare, topAction } from "./actions";
import type { WinProbability } from "./logic";
import { useLeagueApi, useLeagueRow } from "@/lib/league";
import { sleeperLeagueUrl } from "@/lib/sleeper";
import { Confidence, Delta } from "@/viz";

function Action({ action, odds, sleeperUrl }: { action: ActionRow; odds: WinProbability | null; sleeperUrl: string | null }) {
  const gain = actionGain(action);
  const share = actionShare(action, odds);
  return (
    <div className="flex flex-col items-start gap-1.5 md:flex-row md:flex-wrap md:items-center md:gap-x-3.5">
      <span className={chipClass}>{action.kind}</span>
      <b className="text-heading font-semibold">{actionSentence(action.text)}</b>
      {gain !== null && (
        <span className="whitespace-nowrap text-caption">
          <Delta points={gain} /> <span className="text-muted">points</span>
        </span>
      )}
      {share !== null && <Confidence share={share} />}
      {sleeperUrl && (
        <span className="-my-3 md:ml-auto">
          <ExternalLink href={sleeperUrl}>Open in Sleeper</ExternalLink>
        </span>
      )}
    </div>
  );
}

/** My team's key panel: the league's one move worth making now, or that nothing stands out. */
export function DoThisNow({ odds }: { odds: WinProbability | null }) {
  const actions = useLeagueApi("/api/leagues/{league}/actions");
  const league = useLeagueRow();
  const sleeperUrl = league?.league_id ? sleeperLeagueUrl(league.league_id) : null;
  return (
    <Section title="Do this now" variant="key">
      <ApiBoundary state={actions}>
        {(rows) => {
          const top = topAction(rows, odds);
          return top ? (
            <Action action={top} odds={odds} sleeperUrl={sleeperUrl} />
          ) : (
            <p className="text-body text-muted">Nothing stands out: the lineup is set and no add moves the odds.</p>
          );
        }}
      </ApiBoundary>
    </Section>
  );
}
