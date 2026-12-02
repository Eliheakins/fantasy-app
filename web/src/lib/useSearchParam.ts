import { useCallback } from "react";
import { useSearchParams } from "react-router";

/** One URL search param and its setter: a string sets it, null removes it; the other params stay and history is replaced. */
export function useSearchParam(key: string): [string | null, (next: string | null) => void] {
  const [params, setParams] = useSearchParams();
  const set = useCallback(
    (next: string | null) =>
      setParams(
        (prev) => {
          const out = new URLSearchParams(prev);
          if (next === null) out.delete(key);
          else out.set(key, next);
          return out;
        },
        { replace: true },
      ),
    [key, setParams],
  );
  return [params.get(key), set];
}

/** A search param with a fixed set of values: `parse` maps the raw value (null when absent) to one, and the setter
 * writes null for `fallback`, so the default leaves the URL clean. */
export function useEnumParam<T extends string>(key: string, parse: (raw: string | null) => T, fallback: T): [T, (next: T) => void] {
  const [raw, setRaw] = useSearchParam(key);
  const set = useCallback((next: T) => setRaw(next === fallback ? null : next), [fallback, setRaw]);
  return [parse(raw), set];
}
