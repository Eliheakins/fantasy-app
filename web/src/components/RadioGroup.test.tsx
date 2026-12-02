import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { RadioGroup } from "./RadioGroup";

const OPTIONS = [
  { key: "a", label: "A" },
  { key: "b", label: "B" },
  { key: "c", label: "C" },
] as const;

function Harness() {
  const [v, setV] = useState<"a" | "b" | "c">("a");
  return <RadioGroup label="Pick" options={OPTIONS} value={v} onChange={setV} />;
}

describe("RadioGroup", () => {
  it("arrow keys move and wrap the selection, with a roving tab stop", async () => {
    render(<Harness />);
    const radio = (n: string) => screen.getByRole("radio", { name: n });
    expect(radio("B")).toHaveAttribute("tabindex", "-1");
    radio("A").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(radio("B")).toBeChecked();
    expect(radio("B")).toHaveFocus();
    expect(radio("B")).toHaveAttribute("tabindex", "0");
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(radio("C")).toBeChecked();
  });

  it("keeps one tab stop when the value matches no option", () => {
    render(<RadioGroup label="Pick" options={OPTIONS} value={"" as "a"} onChange={() => {}} />);
    expect(screen.getByRole("radio", { name: "A" })).toHaveAttribute("tabindex", "0");
    expect(screen.getAllByRole("radio").filter((r) => r.getAttribute("tabindex") === "0")).toHaveLength(1);
  });

  it("ignores a click on the chosen option, and the capsule look puts the options in one scrolling capsule", async () => {
    const onChange = vi.fn();
    render(<RadioGroup label="Pick" look="capsule" options={OPTIONS} value="b" onChange={onChange} />);
    await userEvent.click(screen.getByRole("radio", { name: "B" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("radiogroup", { name: "Pick" })).toHaveClass("rounded-full", "overflow-x-auto");
    expect(screen.getByRole("radio", { name: "B" })).toHaveClass("bg-forest");
    expect(screen.getByRole("radio", { name: "A" })).not.toHaveClass("bg-forest");
  });
});
