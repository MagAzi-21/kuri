(() => {
const STORAGE_KEYS = {
  PROFILE: 'kuri_tma_profile_v1',
  PASSES: 'kuri_tma_passes_v1',
  CHANNEL_VERIFIED: 'kuri_tma_channel_verified_v1',
  THEME: 'kuri_tma_theme_v1',
};

const EVENTS_DATA = [
  {
    id: 'aws-sbg-jimma-2026',
    title: 'AWS Student Builder Group: Jimma Kickoff',
    shortTitle: 'AWS SBG Jimma Kickoff',
    category: 'Workshops',
    type: 'event',
    featured: true,
    dateISO: '2026-12-18T14:00:00+03:00',
    dateDisplay: 'Dec 18, 2026 • 2:00 PM EAT',
    venue: 'Jimma Institute of Technology (JiT), Main Auditorium',
    city: 'Jimma',
    organizer: 'Kuri Creatives & Events x SPEC',
    capacity: 150,
    registered: 124,
    prizeOrPerk: 'AWS Cloud Credits + Builder Swag',
    overview:
      'Official launch of the AWS Student Builder Group at Jimma University. Hands-on cloud architecture session, live EC2 & serverless deployment lab, and builder networking.',
    tracks: ['Cloud Fundamentals', 'Live AWS Sandbox', 'Student Builder Onboarding'],
    eligibility: [
      { id: 'tg_channel', type: 'channel', label: 'Active member of @KuriCreatives Telegram channel', required: true },
      { id: 'student_status', type: 'toggle', label: 'I am an active university student or tech builder in Ethiopia', required: true },
      { id: 'laptop_ready', type: 'toggle', label: 'I will bring a laptop or mobile device for the live cloud lab', required: true },
    ],
  },
  {
    id: 'ethiobuild-cloud-run-2027',
    title: 'EthioBuild 48-Hour Cloud & AI Run',
    shortTitle: 'EthioBuild 48h Run',
    category: 'Hackathons',
    type: 'run',
    featured: false,
    dateISO: '2027-01-10T09:00:00+03:00',
    dateDisplay: 'Jan 10 – 12, 2027 • 48h Sprint',
    venue: 'Addis Ababa Science Museum / Hybrid',
    city: 'Addis Ababa',
    organizer: 'Kuri Creatives & Events',
    capacity: 200,
    registered: 162,
    prizeOrPerk: '75,000 ETB + AWS Credits',
    teamRule: '2 – 4 Builders per Squad',
    overview:
      'A high-intensity 48-hour engineering run challenging Ethiopian student squads to ship production-ready FinTech, AgriTech, and AI civic solutions.',
    tracks: ['AI & Local NLP', 'Cloud Infrastructure', 'FinTech & Payments'],
    eligibility: [
      { id: 'tg_channel', type: 'channel', label: 'Active member of @KuriCreatives Telegram channel', required: true },
      { id: 'github_ready', type: 'toggle', label: 'I have an active GitHub account for repository submission', required: true },
      { id: 'commit_48h', type: 'toggle', label: 'Available to build and demo during the 48-hour sprint window', required: true },
    ],
  },
  {
    id: 'addis-ui-motion-lab-2026',
    title: 'Addis UI/UX & Motion Systems Lab',
    shortTitle: 'Addis UI/UX Motion Lab',
    category: 'Creative',
    type: 'event',
    featured: false,
    dateISO: '2026-12-27T13:30:00+03:00',
    dateDisplay: 'Dec 27, 2026 • 1:30 PM EAT',
    venue: 'Bole Creative Hub, Addis Ababa',
    city: 'Addis Ababa',
    organizer: 'Kuri Creatives & Events',
    capacity: 60,
    registered: 54,
    prizeOrPerk: 'Design System Kit + Certificate',
    overview:
      'Deep-dive creative engineering workshop focused on dark-mode design systems, micro-interactions, and Figma-to-code workflows.',
    tracks: ['Design Tokens', 'Micro-Interactions', 'Portfolio Critique'],
    eligibility: [
      { id: 'tg_channel', type: 'channel', label: 'Active member of @KuriCreatives Telegram channel', required: true },
      { id: 'portfolio_ready', type: 'toggle', label: 'I have a Figma, Behance, Dribbble, or GitHub link ready', required: true },
    ],
  },
];

const DEFAULT_PROFILE = {
  tgId: 10029384,
  fullName: 'Mikiyas Abesha',
  handle: '@MagAzi_21',
  phone: '+251 911 234 567',
  organization: 'Jimma University - JiT',
  role: 'Backend / Cloud',
  github: 'https://github.com/mikiyas-abesha',
  photoUrl: '',
};

const SEED_PASSES = [
  {
    passId: 'KCE-2026-8419',
    eventId: 'addis-ui-motion-lab-2026',
    eventTitle: 'Addis UI/UX & Motion Systems Lab',
    dateDisplay: 'Dec 27, 2026 • 1:30 PM EAT',
    venue: 'Bole Creative Hub, Addis Ababa',
    attendeeName: 'Mikiyas Abesha',
    handle: '@MagAzi_21',
    role: 'Backend / Cloud',
    squadMode: 'Solo',
    squadCode: null,
    status: 'CONFIRMED',
    checkedIn: false,
    checkedInAt: null,
    createdAt: '2026-12-08T10:15:00Z',
  },
];

window.KuriNewData = {
  STORAGE_KEYS,
  EVENTS_DATA,
  DEFAULT_PROFILE,
  SEED_PASSES,
};
})();
