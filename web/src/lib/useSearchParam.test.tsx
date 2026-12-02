import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { useEnumParam } from "./useSearchParam";

const parse = (raw: string | null): "a" | "b" => (raw === "b" ? "b" : "a");

function setup(entry: string) {
  const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[entry]}>{children}</MemoryRouter>;
  return renderHook(() => ({ param: useEnumParam("mode", parse, "a"), search: useLocation().search }), { wrapper });
}

describe("useEnumParam", () => {
  it("parses the raw value and writes a non-default value, keeping the other params", () => {
    const { result } = setup("/x?keep=1");
    expect(result.current.param[0]).toBe("a");
    act(() => result.current.param[1]("b"));
    expect(result.current.param[0]).toBe("b");
    expect(result.current.search).toBe("?keep=1&mode=b");
  });

  it("removes the param when the default is chosen", () => {
    const { result } = setup("/x?mode=b&keep=1");
    act(() => result.current.param[1]("a"));
    expect(result.current.search).toBe("?keep=1");
  });
});
