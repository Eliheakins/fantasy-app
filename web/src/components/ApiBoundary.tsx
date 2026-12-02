import { type ReactNode, useEffect, useState } from "react";
import { type ApiState, elapsedSeconds } from "@/api/envelope";
import { Button } from "@/components/ui/button";
import { alertLineClass } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import { capitalize } from "@/lib/who";

/** Plain muted line, for states that have no extra chrome. */
function Message({ children, role }: { children: ReactNode; role?: "status" | "alert" }) {
  return (
    <p role={role} className="measure py-6 text-body text-muted">
      {children}
    </p>
  );
}

/** The no-data copy. */
export function NoData({ message }: { message?: string }) {
  if (message) return <Message>{message}</Message>;
  return <Message>No data yet. It appears after the next data refresh.</Message>;
}

/** Reserves room so the page does not jump when data arrives. Also the fallback while a lazy page loads. */
export function Loading() {
  return (
    <div role="status" aria-busy="true" className="min-h-[160px] space-y-3 py-4">
      <span className="sr-only">Loading…</span>
      <div aria-hidden className="h-5 w-1/3 animate-pulse rounded bg-panel" />
      <div aria-hidden className="h-24 animate-pulse rounded bg-panel" />
      <div aria-hidden className="h-5 w-1/2 animate-pulse rounded bg-panel" />
    </div>
  );
}

/** Looks unlike loading: amber edge, plain sentence, the cause in small type, and a way to try again. */
function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="my-4 border-l-4 border-warning-edge bg-panel px-4 py-3">
      <p className="text-body font-semibold">This did not load.</p>
      <p className="text-caption text-muted">{message}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} className="mt-2">
          Try again
        </Button>
      )}
    </div>
  );
}

function Running({ startedAt }: { startedAt: string | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const seconds = elapsedSeconds(startedAt, now);
  return <Message role="status">Working{seconds === null ? "" : `, ${seconds} s so far`}. This page updates when it finishes.</Message>;
}

type ApiBoundaryProps<T> = { state: ApiState<T>; children: (data: T) => ReactNode };

/** Renders loading, running (with elapsed time), no-data and error states; children get the data. */
export function ApiBoundary<T>({ state, children }: ApiBoundaryProps<T>) {
  switch (state.kind) {
    case "loading":
      return <Loading />;
    case "running":
      return <Running startedAt={state.startedAt} />;
    case "no_data":
      return <NoData message={state.message} />;
    case "error":
      return <ErrorState message={state.error.message} onRetry={state.retry} />;
    case "ready":
      return <>{children(state.data)}</>;
  }
}

type StateLineProps<T> = {
  state: ApiState<T>;
  /** What is loading, with its article: "the score", "your roster". */
  what: string;
  /** Said after "did not load" in the error line: ", so deadlines are not shown". */
  detail?: string;
  className?: string;
  /** The ready data; leave it out where the block renders its data elsewhere and only needs the other lines. */
  children?: (data: T) => ReactNode;
};

const LINE = "text-caption text-muted";

/** `ApiBoundary` as one small line, for a block that should not jump or show a skeleton (a score corner, a row of
 * chips): "Loading the score…", "Still working on the score.", the no-data message, or "The score did not load: …". */
export function StateLine<T>({ state, what, detail = "", className, children }: StateLineProps<T>) {
  switch (state.kind) {
    case "loading":
      return (
        <p role="status" className={cn(LINE, className)}>
          Loading {what}…
        </p>
      );
    case "running":
      return (
        <p role="status" className={cn(LINE, className)}>
          Still working on {what}.
        </p>
      );
    case "no_data":
      return <p className={cn(LINE, className)}>{state.message}</p>;
    case "error":
      return (
        <p role="alert" className={cn(alertLineClass, className)}>
          {capitalize(what)} did not load{detail}: {state.error.message}
        </p>
      );
    case "ready":
      return <>{children?.(state.data)}</>;
  }
}
