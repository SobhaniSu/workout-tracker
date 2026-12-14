// "80 kg × 8 · 90 kg × 5, 6, 6" (lib/compare.ts formatSetsCompact) that
// wraps between weight groups, never inside one.
export function SetsSummary({ text }: { text: string }) {
  return (
    <>
      {text.split(" · ").map((group, index) => (
        <span key={index}>
          {index > 0 && " · "}
          <span className="whitespace-nowrap">{group}</span>
        </span>
      ))}
    </>
  );
}
