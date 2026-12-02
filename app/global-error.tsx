"use client";

export default function GlobalError({ reset }: { reset: () => void }) {
  return <html lang="en"><body style={{ padding: "2rem", fontFamily: "system-ui" }}><main>
    <h1>The inventory workspace is temporarily unavailable</h1><button type="button" onClick={reset}>Try again</button>
  </main></body></html>;
}
