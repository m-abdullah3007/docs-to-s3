export default function NotFound() {
  return (
    <div style={{ color: "#e6edf3", fontFamily: "sans-serif", display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", margin: 0 }}>
      <div style={{ textAlign: "center" }}>
        <h1 style={{ fontSize: "4rem", margin: 0 }}>404</h1>
        <p style={{ color: "#8b949e" }}>Page not found</p>
        <a href="/" style={{ color: "#58a6ff" }}>Go home</a>
      </div>
    </div>
  );
}
