export interface CreatorProfile {
  fullName: string;
  preferredName: string;
  headline: string;
  location: string;
  institution: string;
  role: string;
  bio: string;
  projectsSummary: string;
  githubUsername: string;
  websiteUrl?: string;
  updatedAt?: number;
}

export interface CreatorLiveSummary {
  fullName: string;
  preferredName: string;
  headline: string;
  location: string;
  institution: string;
  role: string;
  bio: string;
  projectsSummary: string;
  githubUsername: string;
  githubUrl: string;
  websiteUrl?: string;
  liveSources: {
    firestoreConnected: boolean;
    githubConnected: boolean;
    githubRepoCount: number | null;
    latestRepos: Array<{
      name: string;
      description: string;
      language: string;
      url: string;
      pushedAt: string;
    }>;
    githubBio?: string;
    lastSyncedAt: number;
  };
}

export const CREATOR_ADMIN_EMAIL = 'eleboryison@gmail.com';

export const DEFAULT_CREATOR_PROFILE: CreatorProfile = {
  fullName: 'Mr. Endurance Peter Nyiam',
  preferredName: 'Mr. Endurance Peter Nyiam',
  headline:
    'Distinguished Educator · Quantitative Financial Trader · Sports Analytics Strategist · Author · AI & Systems Architect',
  location: 'Abuja, Nigeria',
  institution:
    'Beautiful Beginning Academy (BBA) · Kokoeka Nasa-Okolie Educational Foundation (KONEF — Content Manager & Editor)',
  role: 'Senior Educational Strategist & Academic Specialist; Content Manager & Editor (KONEF)',
  bio: 'A distinguished educator, quantitative financial trader, sports analytics strategist, published author, and AI systems architect, who also serves as Content Manager and Editor for the Kokoeka Nasa-Okolie Educational Foundation (KONEF). Renowned for rigorous academic curriculum leadership, preparing scholars for elite international examinations (Cambridge Stage 8, Cambridge IGCSE, SAT, IELTS, and advanced tertiary qualifying assessments), national championship debate coaching, organizing school TEDx conferences ("RETHINK"), and empirical research including the CAIRE Model (Contextualized AI Acceptance–Risk Equilibrium).',
  projectsSummary:
    'Principal architect of ONENU, PICKWISE HUB, TutorDesk, Xylos FX, Obsidian X, Obsidian Liquidity Terminal, CandleCraft, and Xylos (Android), alongside advanced quantitative sports prediction systems (Singularity Strike Syndicate, THE ORACLE SPORTS ANALYST, and THE SOVEREIGN ODDS ENGINE using Poisson, Dixon-Coles, and Monte Carlo frameworks). Author of literary essays and creator of the AI & Us digital knowledge platform.',
  githubUsername: 'eleboryison',
  websiteUrl: 'https://github.com/eleboryison',
};
