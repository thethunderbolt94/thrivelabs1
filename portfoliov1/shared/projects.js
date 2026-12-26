// projects.js — the real work, and nothing invented.
// Do not add stats, quotes, prices, awards or clients that are not in this file.
// "concept" projects were built by Thrive Labs as proposals and were not commissioned: keep that label visible.
const img = (name) => new URL('./img/' + name, import.meta.url).href;
const shots = (id) => ({
  hero: img(id + '-hero.jpg'),          // 2048 x 1280, the top of the site on a desktop screen
  heroSmall: img(id + '-hero-1280.jpg'),// 1280 x 800, use this one on phones
  tall: img(id + '-tall.jpg'),          // 1024 x 2560, four screens of the site stacked (for a slow "scrolling site" effect)
  phone: img(id + '-phone.jpg'),        // 780 x 1688, the site on a phone
});

export const PROJECTS = [
  { id: 'thompson', name: 'Thompson Painting', kind: 'client', kindLabel: 'Client site', sector: 'Painters · Greater Vancouver',
    blurb: 'A family painting company’s story, rebuilt around its own job photos.', meta: 'Story · Copy · SEO',
    url: 'https://www.thompsonpainting.ca/', host: 'thompsonpainting.ca', accent: '#d8452f', tone: 'dark', img: shots('thompson') },
  { id: 'vahan', name: 'Vahan Bedros', kind: 'client', kindLabel: 'Client site', sector: 'Speaking and voice coach · Vancouver',
    blurb: 'A coach’s brand site, built to be found by people, Google and AI assistants.', meta: 'Brand · Copy · AI search',
    url: 'https://vahanbedros.com/', host: 'vahanbedros.com', accent: '#e0b252', tone: 'dark', img: shots('vahan') },
  { id: 'pocketchief', name: 'Pocket Chief', kind: 'product', kindLabel: 'Our product', sector: 'LinkedIn content system',
    blurb: 'One voice note in. A LinkedIn post in your own voice out, published when you approve.', meta: 'Product · Site · Content',
    url: 'https://pocketchief.app/', host: 'pocketchief.app', accent: '#4f7cf7', tone: 'dark', img: shots('pocketchief') },
  { id: 'nats', name: 'NATS Nursery', kind: 'concept', kindLabel: 'Concept build', sector: 'Native-plant wholesaler · Langley BC',
    blurb: 'A proposed site for a wholesale native-plant grower. A concept, not commissioned work.', meta: 'Concept · Design · Build',
    url: 'https://thrivelabs.ca/natsnursery-demo/', host: 'thrivelabs.ca/natsnursery-demo', accent: '#7fb069', tone: 'dark', img: shots('nats') },
  { id: 'younme', name: 'You N Me’ Café', kind: 'concept', kindLabel: 'Concept build', sector: 'Neighbourhood café · New Westminster',
    blurb: 'A proposed site that opens on one line: order a coffee. A concept, not commissioned work.', meta: 'Concept · Design · Build',
    url: 'https://thrivelabs.ca/younme-demo/', host: 'thrivelabs.ca/younme-demo', accent: '#c96a3c', tone: 'light', img: shots('younme') },
  { id: 'hunter', name: 'Hunter Express', kind: 'concept', kindLabel: 'Concept build', sector: 'Freight carrier · Brampton ON',
    blurb: 'A proposed site for a cross-border truckload carrier. A concept, not commissioned work.', meta: 'Concept · Design · Build',
    url: 'https://thrivelabs.ca/hunterexpress-demo/', host: 'thrivelabs.ca/hunterexpress-demo', accent: '#e0283a', tone: 'dark', img: shots('hunter') },
  // The last stop is an invitation, not a project: it has no screenshot. Design it as its own moment.
  { id: 'cta', name: 'Your project', kind: 'open', kindLabel: 'Open slot', sector: 'The next build',
    blurb: 'Tell us what you’re building. We reply within 24 hours.', meta: 'Start a project',
    url: 'https://thrivelabs.ca/#contact', host: 'thrivelabs.ca', cta: 'Let’s talk', accent: '#FFB020', tone: 'dark', img: null },
];

export const STUDIO = {
  name: 'Thrive Labs',
  home: 'https://thrivelabs.ca/',
  contact: 'https://thrivelabs.ca/#contact',
  line: 'Websites, apps and AI agents, built for small businesses.',   // Thrive Labs always speaks as "we"
};
