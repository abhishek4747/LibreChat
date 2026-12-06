/** rasoi: a spec's `badge` (a price tier, say), right-aligned on its row in the model menu. */
export default function SpecBadge({ badge }: { badge?: string }) {
  if (!badge) {
    return null;
  }
  return (
    <span className="text-text-secondary ml-auto shrink-0 self-center ps-2 text-xs tabular-nums">
      {badge}
    </span>
  );
}
