export function NoEvent() {
  return (
    <main className="screen" style={{ padding: 20, justifyContent: "center" }}>
      <h1 className="cond" style={{ fontSize: 40 }}>No event yet</h1>
      <p>The organiser hasn&apos;t set up the weekend. Run <code>npm run db:seed</code>.</p>
    </main>
  );
}
