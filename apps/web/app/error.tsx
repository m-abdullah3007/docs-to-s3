"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div style={{ color: "#e6edf3", fontFamily: "sans-serif", display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", margin: 0 }}>
      <div style={{ textAlign: "center" }}>
        <h1 style={{ fontSize: "4rem", margin: 0 }}>500</h1>
        <p style={{ color: "#8b949e" }}>Something went wrong</p>
        <button onClick={reset} style={{ color: "#58a6ff", background: "none", border: "none", cursor: "pointer" }}>
          Try again
        </button>
      </div>
    </div>
  );
}
