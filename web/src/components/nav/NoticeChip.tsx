import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { NoticeDetails, noticeLabel, useNotices } from "./notices";

/** "2 data notices" as an amber chip on the header band that opens the details; nothing when the data is fine. */
export function NoticeChip() {
  const messages = useNotices();
  return (
    <div aria-live="polite" role="status">
      {messages.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              size="sm"
              className="gap-1 border border-warning-edge bg-warning-bg font-semibold whitespace-nowrap text-warning hover:bg-warning-bg md:min-h-8"
            >
              {noticeLabel(messages.length)}
              <ChevronDown aria-hidden size={14} />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" aria-label="Data notices">
            <NoticeDetails messages={messages} />
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
