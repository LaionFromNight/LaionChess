export interface BoardThemeDef {
  label: string;
  light: string;
  dark: string;
  coordL: string;
  coordD: string;
}

export const BOARD_THEMES = {
  classic: { label: 'Classic Wood', light: '#f0d9b5', dark: '#b58863', coordL: '#b58863', coordD: '#f0d9b5' },
  neon: { label: 'Neon Cyber', light: '#1e293b', dark: '#0f172a', coordL: '#38bdf8', coordD: '#22d3ee' },
  forest: { label: 'Emerald Forest', light: '#eeeed2', dark: '#769656', coordL: '#769656', coordD: '#eeeed2' },
  ice: { label: 'Arctic Ice', light: '#dee3e6', dark: '#8ca2ad', coordL: '#5c7684', coordD: '#dee3e6' },
  slate: { label: 'Dark Slate', light: '#94a3b8', dark: '#334155', coordL: '#334155', coordD: '#e2e8f0' },
  walnut: { label: 'Walnut', light: '#e8d0aa', dark: '#8d5b3c', coordL: '#8d5b3c', coordD: '#e8d0aa' },
  mahogany: { label: 'Mahogany', light: '#ebd5b3', dark: '#7a3b2e', coordL: '#7a3b2e', coordD: '#ebd5b3' },
  oak: { label: 'Golden Oak', light: '#f3dfc1', dark: '#ba8c52', coordL: '#ba8c52', coordD: '#f3dfc1' },
  maple: { label: 'Canadian Maple', light: '#f7ebd4', dark: '#c99765', coordL: '#c99765', coordD: '#f7ebd4' },
  bamboo: { label: 'Bamboo', light: '#ede4c8', dark: '#a6915c', coordL: '#a6915c', coordD: '#ede4c8' },
  marble: { label: 'Carrara Marble', light: '#f1f5f9', dark: '#64748b', coordL: '#475569', coordD: '#f1f5f9' },
  obsidian: { label: 'Obsidian', light: '#3f3f46', dark: '#18181b', coordL: '#a1a1aa', coordD: '#e4e4e7' },
  midnight: { label: 'Midnight Blue', light: '#cbd5e1', dark: '#1e3a8a', coordL: '#1e3a8a', coordD: '#cbd5e1' },
  ocean: { label: 'Deep Ocean', light: '#d6eaf8', dark: '#2874a6', coordL: '#1b4f72', coordD: '#d6eaf8' },
  lagoon: { label: 'Blue Lagoon', light: '#d1f2eb', dark: '#148f77', coordL: '#0e6251', coordD: '#d1f2eb' },
  mint: { label: 'Fresh Mint', light: '#e8f8f5', dark: '#48c9b0', coordL: '#117864', coordD: '#e8f8f5' },
  sage: { label: 'Sage Garden', light: '#e5ece4', dark: '#6b8e6b', coordL: '#4a664a', coordD: '#e5ece4' },
  olive: { label: 'Olive Grove', light: '#ecebd5', dark: '#7d8442', coordL: '#565b2d', coordD: '#ecebd5' },
  moss: { label: 'Nordic Moss', light: '#dfe7dc', dark: '#4f6d52', coordL: '#364b38', coordD: '#dfe7dc' },
  sand: { label: 'Sahara Sand', light: '#f6ebd8', dark: '#c29b61', coordL: '#8c6b3b', coordD: '#f6ebd8' },
  terracotta: { label: 'Terracotta', light: '#f4dcd2', dark: '#b85d43', coordL: '#7d3926', coordD: '#f4dcd2' },
  crimson: { label: 'Royal Crimson', light: '#f5d5d5', dark: '#991b1b', coordL: '#7f1d1d', coordD: '#f5d5d5' },
  ruby: { label: 'Ruby Velvet', light: '#fce7f3', dark: '#be185d', coordL: '#831843', coordD: '#fce7f3' },
  rose: { label: 'Dusty Rose', light: '#f7e4e8', dark: '#b86b77', coordL: '#84424d', coordD: '#f7e4e8' },
  plum: { label: 'Imperial Plum', light: '#ede4f2', dark: '#6b3fa0', coordL: '#4c2875', coordD: '#ede4f2' },
  violet: { label: 'Electric Violet', light: '#e9d5ff', dark: '#6d28d9', coordL: '#4c1d95', coordD: '#e9d5ff' },
  lavender: { label: 'Lavender Mist', light: '#f3e8ff', dark: '#9333ea', coordL: '#6b21a8', coordD: '#f3e8ff' },
  indigo: { label: 'Indigo Night', light: '#e0e7ff', dark: '#3730a3', coordL: '#312e81', coordD: '#e0e7ff' },
  cobalt: { label: 'Cobalt Steel', light: '#dbeafe', dark: '#1d4ed8', coordL: '#1e3a8a', coordD: '#dbeafe' },
  teal: { label: 'Teal Horizon', light: '#ccfbf1', dark: '#0f766e', coordL: '#115e59', coordD: '#ccfbf1' },
  amber: { label: 'Warm Amber', light: '#fef3c7', dark: '#b45309', coordL: '#78350f', coordD: '#fef3c7' },
  honey: { label: 'Golden Honey', light: '#fef9c3', dark: '#ca8a04', coordL: '#854d0e', coordD: '#fef9c3' },
  copper: { label: 'Brushed Copper', light: '#f5dfd3', dark: '#a0522d', coordL: '#6e361c', coordD: '#f5dfd3' },
  bronze: { label: 'Antique Bronze', light: '#ebe0cc', dark: '#7c6240', coordL: '#524028', coordD: '#ebe0cc' },
  graphite: { label: 'Graphite', light: '#d4d4d8', dark: '#52525b', coordL: '#27272a', coordD: '#f4f4f5' },
  charcoal: { label: 'Charcoal', light: '#a1a1aa', dark: '#27272a', coordL: '#18181b', coordD: '#e4e4e7' },
  tournament: { label: 'Tournament Green', light: '#ffffdd', dark: '#86a666', coordL: '#5e7a42', coordD: '#ffffdd' },
  lichess: { label: 'Lichess Classic', light: '#f0d9b5', dark: '#b58863', coordL: '#8c6239', coordD: '#f0d9b5' },
  chesscom: { label: 'Club Green', light: '#eeeed2', dark: '#769656', coordL: '#59733f', coordD: '#eeeed2' },
  retro: { label: '8-Bit Retro', light: '#d8f8d8', dark: '#388e3c', coordL: '#1b5e20', coordD: '#d8f8d8' },
  synthwave: { label: 'Synthwave', light: '#2e1065', dark: '#1e1b4b', coordL: '#f472b6', coordD: '#38bdf8' },
  matrix: { label: 'Matrix Code', light: '#14261c', dark: '#07120c', coordL: '#22c55e', coordD: '#4ade80' },
  dracula: { label: 'Dracula', light: '#44475a', dark: '#282a36', coordL: '#bd93f9', coordD: '#f8f8f2' },
  nord: { label: 'Nord Frost', light: '#d8dee9', dark: '#4c566a', coordL: '#2e3440', coordD: '#eceff4' },
  gruvbox: { label: 'Gruvbox Warm', light: '#ebdbb2', dark: '#7c6f64', coordL: '#504945', coordD: '#fbf1c7' },
  solarized: { label: 'Solarized', light: '#eee8d5', dark: '#586e75', coordL: '#073642', coordD: '#fdf6e3' },
  monokai: { label: 'Monokai', light: '#49483e', dark: '#272822', coordL: '#a6e22e', coordD: '#f8f8f2' },
  espresso: { label: 'Espresso', light: '#e6d5c3', dark: '#4b3621', coordL: '#362516', coordD: '#e6d5c3' },
  sakura: { label: 'Sakura Blossom', light: '#fff0f5', dark: '#db7093', coordL: '#9e3b5c', coordD: '#fff0f5' },
  aurora: { label: 'Aurora Borealis', light: '#d1fae5', dark: '#065f46', coordL: '#064e3b', coordD: '#d1fae5' },
} as const satisfies Record<string, BoardThemeDef>;

export type BoardTheme = keyof typeof BOARD_THEMES;
