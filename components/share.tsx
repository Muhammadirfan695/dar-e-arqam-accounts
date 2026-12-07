"use client";
import { toast } from "sonner";
import { Button, buttonVariants } from "./ui/button";
import { useState } from "react";
export function Share({
  message,
  url,
  salary = false,
}: {
  message: string;
  url: string;
  salary?: boolean;
}) {
  const [fallback, setFallback] = useState(false);
  return (
    <div className="no-print space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => window.print()} variant="outline">
          {salary ? "Print salary slip" : "Print (3-Copy Challan)"}
        </Button>
        <a
          className={buttonVariants()}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {salary ? "Send salary slip on WhatsApp" : "Send on WhatsApp"}
        </a>
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(message);
              toast.success("Text copied.");
            } catch {
              setFallback(true);
              toast.info("Select and copy the text below.");
            }
          }}
        >
          Copy text
        </Button>
      </div>
      {fallback && (
        <textarea
          aria-label="Voucher text to copy"
          className="control"
          readOnly
          rows={12}
          value={message}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}
