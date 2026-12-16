"use client";
import { useEffect, useRef, useState } from "react";
import { finishOpenRouter } from "@/lib/agent/connection";

// Where OpenRouter sends people back after they approve the connection.
export default function Page() {
  const started = useRef(false),
    [result, show] = useState<{ back: string; error: string } | null>(null);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const query = location.search;
    // Keep the one-time code out of the browser history.
    history.replaceState(null, "", "/connect");
    finishOpenRouter(query)
      .catch(() => ({
        back: "/workspace",
        error: "Numa couldn’t finish the sign-in. Try again.",
      }))
      .then((r) => (r.error ? show(r) : location.replace(r.back)));
  }, []);
  return (
    <main style={{ padding: "18vh 24px", textAlign: "center" }}>
      {result ? (
        <>
          <p role="alert">{result.error}</p>
          <p>
            <a href={result.back}>Back to Numa</a>
          </p>
        </>
      ) : (
        <p role="status">Connecting…</p>
      )}
    </main>
  );
}
