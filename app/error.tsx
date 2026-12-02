"use client";

export default function ErrorScreen({ reset }: { reset: () => void }) {
  return <main className="inv-not-found"><h1>The workspace could not load</h1>
    <p>Check that the local database file is accessible, then try again.</p>
    <button className="inv-button inv-primary" type="button" onClick={reset}>Try again</button>
  </main>;
}
