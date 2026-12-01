"use client";

// The last resort, if the app's frame itself broke: its own page, without the
// app's styles or fonts, in the chapter's colors.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#faf9f7",
          color: "#1a1a1a",
          fontFamily: "system-ui, -apple-system, sans-serif",
          textAlign: "center",
          padding: 24,
        }}
      >
        <title>KTP Hub</title>
        <div style={{ maxWidth: 320 }}>
          <h1 style={{ color: "#194483", fontSize: 28, margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#5f6368", margin: "8px 0 24px" }}>KTP Hub didn&apos;t load. Check your connection and try again.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              width: "100%",
              height: 48,
              border: 0,
              borderRadius: 12,
              background: "#234c8b",
              color: "#fff",
              fontSize: 17,
              fontWeight: 600,
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
