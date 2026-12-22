"use client";

import { useState } from "react";
import { CopyIcon } from "./icons";

export function CopyCheckInLinkButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };
  return <button className="button copy-link" type="button" onClick={copy}><CopyIcon width={17} height={17}/>{copied ? "Zkopírováno" : "Kopírovat odkaz"}</button>;
}
