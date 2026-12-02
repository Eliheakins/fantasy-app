import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import type { ReactElement, ReactNode } from "react";
import { eyebrowClass } from "@/components/ui/styles";

type Props = {
  title: string;
  /** The button that opens the sheet; focus returns to it on close. */
  trigger: ReactElement;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
};

/** A phone sheet that drops from under the 52 px bar: focus trapped, Escape, the backdrop and Close shut it. */
export function Sheet({ title, trigger, open, onOpenChange, children }: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-x-0 top-[52px] bottom-0 z-overlay bg-ink/45" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 top-[52px] z-modal max-h-[calc(100dvh-68px)] overflow-y-auto rounded-b-2xl bg-surface px-4 pb-4 text-ink shadow-chrome-scrolled outline-hidden"
        >
          <div className="flex items-center justify-between">
            <Dialog.Title className={eyebrowClass}>{title}</Dialog.Title>
            <Dialog.Close aria-label="Close" className="-mr-2 flex size-[44px] items-center justify-center rounded-full">
              <X aria-hidden size={20} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
