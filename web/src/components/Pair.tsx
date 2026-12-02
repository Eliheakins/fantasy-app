import type { ReactNode } from "react";

type Props = {
  /** Exactly two parts, usually Sections, that answer matched questions. */
  children: [ReactNode, ReactNode];
};

/** Two sections side by side, 56 px apart, from md up; stacked with a rule between below md (`.page-pair` in index.css). */
export function Pair({ children }: Props) {
  return <div className="page-part page-pair">{children}</div>;
}
