export function MorePage() {
  return (
    <div className="p-4 space-y-3">
      <h2 className="font-serif text-text">More</h2>
      <nav className="space-y-2">
        <a href="/goals" className="block px-3 py-2 rounded-lg border border-border text-text hover:bg-secondary">Goals</a>
        <a href="/habits" className="block px-3 py-2 rounded-lg border border-border text-text hover:bg-secondary">Habits</a>
        <a href="/shopping" className="block px-3 py-2 rounded-lg border border-border text-text hover:bg-secondary">Shopping</a>
        <a href="/review" className="block px-3 py-2 rounded-lg border border-border text-text hover:bg-secondary">Review</a>
        <a href="/notes" className="block px-3 py-2 rounded-lg border border-border text-text hover:bg-secondary">Notes</a>
        <a href="/settings" className="block px-3 py-2 rounded-lg border border-border text-text hover:bg-secondary">Settings</a>
      </nav>
    </div>
  );
}

