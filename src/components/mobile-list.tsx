"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

const PAGE = 4;

export function useMobileBatch(resetKey: string) {
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    setShown(PAGE);
  }, [resetKey]);

  return {
    itemClass(index: number) {
      return index >= shown ? "max-md:hidden" : "";
    },
    more(total: number) {
      if (shown >= total) return null;
      return (
        <div className="md:hidden">
          <Button type="button" variant="secondary" onClick={() => setShown((count) => count + PAGE)}>View More</Button>
        </div>
      );
    },
  };
}
