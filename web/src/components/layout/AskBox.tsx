import { MessageCircleQuestion } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { navSearch } from "./navLinks";

/** The question limit the intent endpoint accepts (see NLQPanel). */
const MAX_QUESTION_LENGTH = 2000;

/** The question field: opens /ask?q= keeping league, team and week. */
function AskForm() {
  const [text, setText] = useState("");
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const question = text.trim();
    if (!question) return;
    const params = new URLSearchParams(navSearch("/ask", search, pathname));
    params.set("q", question);
    navigate({ pathname: "/ask", search: params.toString() });
    setText("");
  };
  return (
    <form role="search" onSubmit={submit}>
      <input
        type="text"
        aria-label="Ask a question"
        placeholder="Ask: e.g. start Kelce or Kittle"
        value={text}
        maxLength={MAX_QUESTION_LENGTH}
        onChange={(e) => setText(e.target.value)}
        className="h-8 w-60 min-w-0 rounded-full border border-chrome-field-line bg-chrome-tabs px-4 text-caption text-white placeholder:text-chrome-text"
      />
    </form>
  );
}

/** The header's Ask: the field inline from 1200 px, an "Ask…" button that opens it from 768 to 1199 px. Hidden on /ask,
 * which has its own question box. */
export function AskBox() {
  const { pathname } = useLocation();
  if (pathname === "/ask") return null;
  return (
    <>
      <div className="hidden min-[1200px]:flex">
        <AskForm />
      </div>
      <div className="hidden md:max-[1199px]:block">
        <Popover>
          <PopoverTrigger asChild>
            <Button
              size="sm"
              className="border border-chrome-line bg-chrome-tabs text-chrome-text hover:bg-focus hover:text-white md:min-h-8"
            >
              Ask…
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" aria-label="Ask" className="on-chrome w-auto border-chrome-line bg-forest p-2">
            <AskForm />
          </PopoverContent>
        </Popover>
      </div>
    </>
  );
}

/** The phone bar's Ask: an icon link to /ask keeping league, team and week; hidden on /ask. */
export function AskLink() {
  const { pathname, search } = useLocation();
  if (pathname === "/ask") return null;
  return (
    <Link
      to={{ pathname: "/ask", search: navSearch("/ask", search, pathname) }}
      aria-label="Ask"
      className="inline-flex size-[44px] flex-none items-center justify-center rounded-full text-white"
    >
      <MessageCircleQuestion aria-hidden size={20} />
    </Link>
  );
}
