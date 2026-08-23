/* ==========================================================================
   stories-data.js
   Central story registry: maps each story's slug to its PDF, title and the
   existing story page it belongs to. Both the story cards on index.html and
   the flipbook reader (read.html) read from this single source of truth.

   TO ADD A NEW STORY LATER:
   1. Drop the new PDF into the /stories folder.
   2. Add one new entry below, following the same shape.
   3. Add its slug to STORY_ORDER in the position you want it to read in.
   That's it — no other file needs to change for the reader to pick it up.
   ========================================================================== */

window.STORIES = {
  "rukmini-krishna": {
    slug: "rukmini-krishna",
    title: "Rukmini & Krishna",
    subtitle: "Love by Choice and Courage",
    region: "Vidarbha, Western India",
    pdf: "stories/rukmini-krishna.pdf",
    page: "rukmini-krishna.html"
  },
  "nala-damayanti": {
    slug: "nala-damayanti",
    title: "Nala & Damayanti",
    subtitle: "Love Tested by Separation",
    region: "Vidarbha / Nishadha",
    pdf: "stories/nala-damayanti.pdf",
    page: "nala-damayanti.html"
  },
  "savitri-satyavan": {
    slug: "savitri-satyavan",
    title: "Savitri & Satyavan",
    subtitle: "Love That Challenged Death",
    region: "Mahabharata, Vana Parva",
    pdf: "stories/savitri-satyavan.pdf",
    page: "savitri-satyavan.html"
  },
  "shakuntala-dushyanta": {
    slug: "shakuntala-dushyanta",
    title: "Shakuntala & Dushyanta",
    subtitle: "Love, Truth & Recognition",
    region: "Mahabharata & Kalidasa's Play",
    pdf: "stories/shakuntala-dushyanta.pdf",
    page: "shakuntala-dushyanta.html"
  },
  "usha-aniruddha": {
    slug: "usha-aniruddha",
    title: "Usha & Aniruddha",
    subtitle: "Love Beyond Family Boundaries",
    region: "Puranic Tradition",
    pdf: "stories/usha-aniruddha.pdf",
    page: "usha-aniruddha.html"
  },
  "behula-lakhindar": {
    slug: "behula-lakhindar",
    title: "Behula & Lakhindar",
    subtitle: "Love That Refused to Surrender",
    region: "Bengal, Manasamangal Tradition",
    pdf: "stories/behula-lakhindar.pdf",
    page: "behula-lakhindar.html"
  },
  "andal-ranganatha": {
    slug: "andal-ranganatha",
    title: "Andal & Ranganatha",
    subtitle: "Love as Devotion",
    region: "Tamil Nadu, Sri Vaishnava Tradition",
    pdf: "stories/andal-ranganatha.pdf",
    page: "andal-ranganatha.html"
  }
};

/* Reading order, used for "previous / next story" inside the reader itself. */
const STORY_ORDER = [
  "rukmini-krishna",
  "nala-damayanti",
  "savitri-satyavan",
  "shakuntala-dushyanta",
  "usha-aniruddha",
  "behula-lakhindar",
  "andal-ranganatha"
];
