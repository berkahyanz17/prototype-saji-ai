export type ChangelogEntry = { version: string; date: string; items: string[] };

// Add a new entry at the top for every release (and bump "version" in app.json)
export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.0.0',
    date: '30 Nov 2026',
    items: [
      'Scan bahan dengan AI dan database 95 bahan',
      'Resep AI, Buat resep, dan daftar belanja',
      'Streak, pengingat kedaluwarsa, dan Saji Plus (demo)',
    ],
  },
];