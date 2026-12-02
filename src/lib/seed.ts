import { portraits, workAt } from "@/lib/images";
import { addDays, weekdayIndex } from "@/lib/format";
import { balanceSplit, depositSplit } from "@/lib/money";
import { deriveState } from "@/lib/derive";
import { appointmentDurationForService, holdsAppointmentSlot } from "@/lib/availability";
import { cancellationPolicyFor } from "@/lib/cancellation";
import { socialsFor } from "@/lib/social";
import type {
  Artist,
  AvailabilityDay,
  Booking,
  Category,
  Conversation,
  Customer,
  DemoState,
  LicenseInfo,
  PortfolioItem,
  Review,
  Service,
  SocialPost,
  TattooStyle,
  Transaction,
  TattooShop,
  WorkingHours,
} from "@/lib/types";

const COMMISSION = 12;

// Raise this whenever demo data or persisted state schemas change, so browsers with saved data pick them up.
export const SEED_VERSION = 17;

export const ADMIN_PROFILE = {
  id: "avery-quinn",
  name: "Avery Quinn",
  email: "admin@demo.com",
  title: "Marketplace administrator",
  photo: portraits.avery,
  phone: "212-555-0199",
};

function license(number: string, notes: string, expiresOn = "2027-08-31"): LicenseInfo {
  return {
    licenseNumber: number,
    licenseType: "NYC Tattoo Artist License",
    issuedBy: "New York City Department of Health",
    expiresOn,
    bloodbornePathogenDate: "2026-03-12",
    studioPermit: `SP-${number.slice(-5)}`,
    notes,
  };
}

function hours(closed: number[]): WorkingHours[] {
  return [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    day,
    closed: closed.includes(day),
    open: "11:00",
    close: "19:00",
  }));
}

function availability(closed: number[], booked: string[], salt: number): AvailabilityDay[] {
  const days: AvailabilityDay[] = [];
  for (let index = 0; index < 160; index += 1) {
    const date = addDays("2026-09-01", index);
    const dow = weekdayIndex(date);
    let status: AvailabilityDay["status"] = "open";
    if (closed.includes(dow) || (index + salt) % 13 === 0) status = "blocked";
    if (booked.includes(date)) status = "booked";
    days.push({ date, status });
  }
  return days;
}

interface ArtistInput {
  id: string;
  slug: string;
  name: string;
  email: string;
  phone: string;
  photo: string;
  bio: string;
  borough: string;
  neighborhood: string;
  studioName: string;
  studioAddress: string;
  yearsExperience: number;
  styleIds: string[];
  specialties: string[];
  startingPrice: number;
  featured: boolean;
  verificationStatus: Artist["verificationStatus"];
  verificationNote: string;
  license: LicenseInfo;
  closed: number[];
  booked: string[];
  joinedAt: string;
  instagram: string;
}

const ARTISTS: ArtistInput[] = [
  {
    id: "nova-reyes",
    slug: "nova-reyes",
    name: "Nova Reyes",
    email: "artist@demo.com",
    phone: "347-555-0114",
    photo: portraits.nova,
    bio: "Nova Reyes works in fine line and ornamental blackwork from a private room at Atelier North in Williamsburg. She spent six years between Madrid and Mexico City before coming back to Brooklyn. Most pieces are drawn for the body, not pulled from a flash wall.",
    borough: "Brooklyn",
    neighborhood: "Williamsburg",
    studioName: "Atelier North",
    studioAddress: "118 N 6th Street, Brooklyn, NY 11249",
    yearsExperience: 9,
    styleIds: ["fine-line", "ornamental", "blackwork"],
    specialties: ["Fine line florals", "Ornamental bands", "Small script"],
    startingPrice: 180,
    featured: true,
    verificationStatus: "approved",
    verificationNote: "License and studio permit matched. Approved for public booking.",
    license: license("NYC-TAT-48211", "Active license on file. Bloodborne pathogen training current."),
    closed: [0, 1],
    booked: ["2026-09-14", "2026-11-18", "2026-11-27"],
    joinedAt: "2024-05-16",
    instagram: "@novareyes.ink",
  },
  {
    id: "julian-cho",
    slug: "julian-cho",
    name: "Julian Cho",
    email: "julian.cho@blackline.demo",
    phone: "212-555-0172",
    photo: portraits.julian,
    bio: "Julian Cho has run a Japanese and traditional room on Orchard Street for fourteen years. Large-scale work is booked by the session, with the back piece or sleeve mapped before the first needle goes in.",
    borough: "Manhattan",
    neighborhood: "Lower East Side",
    studioName: "Cho Room",
    studioAddress: "47 Orchard Street, New York, NY 10002",
    yearsExperience: 14,
    styleIds: ["japanese", "traditional"],
    specialties: ["Japanese sleeves", "Traditional flash", "Back pieces"],
    startingPrice: 560,
    featured: true,
    verificationStatus: "approved",
    verificationNote: "Long-standing LES studio. Approved.",
    license: license("NYC-TAT-22018", "Renewed through 2027. Studio permit posted in the room."),
    closed: [0, 1],
    booked: [],
    joinedAt: "2023-11-02",
    instagram: "@choroom.nyc",
  },
  {
    id: "amara-blake",
    slug: "amara-blake",
    name: "Amara Blake",
    email: "amara.blake@blackline.demo",
    phone: "212-555-0144",
    photo: portraits.amara,
    bio: "Amara Blake paints realism and black-and-gray portraiture in Harlem. She is booked for people, pets, and memorial work, and she will say no when a photograph will not translate.",
    borough: "Manhattan",
    neighborhood: "Harlem",
    studioName: "Lenox Atelier",
    studioAddress: "228 Lenox Avenue, New York, NY 10027",
    yearsExperience: 11,
    styleIds: ["realism", "black-gray"],
    specialties: ["Portrait realism", "Pet portraits", "Memorial pieces"],
    startingPrice: 420,
    featured: true,
    verificationStatus: "approved",
    verificationNote: "Approved. Portfolio review completed May 2026.",
    license: license("NYC-TAT-33901", "Harlem studio permit current."),
    closed: [1, 2],
    booked: [],
    joinedAt: "2024-02-11",
    instagram: "@lenoxatelier",
  },
  {
    id: "sage-okonkwo",
    slug: "sage-okonkwo",
    name: "Sage Okonkwo",
    email: "sage.okonkwo@blackline.demo",
    phone: "718-555-0160",
    photo: portraits.sage,
    bio: "Sage Okonkwo builds geometric blackwork in Astoria. The work is measured on the body first — bands, panels, and repeating structures that have to survive movement.",
    borough: "Queens",
    neighborhood: "Astoria",
    studioName: "30th Avenue Studio",
    studioAddress: "31-18 30th Avenue, Astoria, NY 11102",
    yearsExperience: 7,
    styleIds: ["geometric", "blackwork"],
    specialties: ["Geometric bands", "Blackwork panels", "Dotwork"],
    startingPrice: 200,
    featured: false,
    verificationStatus: "approved",
    verificationNote: "Approved after a second look at the studio permit.",
    license: license("NYC-TAT-55120", "Astoria studio permit on file."),
    closed: [0],
    booked: ["2026-10-02"],
    joinedAt: "2025-01-20",
    instagram: "@sage.geometry",
  },
  {
    id: "leo-marino",
    slug: "leo-marino",
    name: "Leo Marino",
    email: "leo.marino@blackline.demo",
    phone: "718-555-0188",
    photo: portraits.leo,
    bio: "Leo Marino has tattooed traditional American and lettering on Staten Island since the late 2000s. Harbor Flash still sells sheets, and the custom work follows the same rules: readable, bold, and finished in the time quoted.",
    borough: "Staten Island",
    neighborhood: "St. George",
    studioName: "Harbor Flash",
    studioAddress: "17 Hyatt Street, Staten Island, NY 10301",
    yearsExperience: 18,
    styleIds: ["traditional", "lettering"],
    specialties: ["American traditional", "Bold lettering", "Cover-ups"],
    startingPrice: 150,
    featured: false,
    verificationStatus: "approved",
    verificationNote: "Approved. Veteran Staten Island license.",
    license: license("NYC-TAT-10442", "Harbor Flash permit posted at the counter."),
    closed: [0],
    booked: ["2026-10-20"],
    joinedAt: "2023-08-09",
    instagram: "@harborflash",
  },
  {
    id: "priya-shah",
    slug: "priya-shah",
    name: "Priya Shah",
    email: "priya.shah@blackline.demo",
    phone: "347-555-0194",
    photo: portraits.priya,
    bio: "Priya Shah draws ornamental and fine-line pieces in Mott Haven. Jewelry-like linework, anklets, and sternum patterns are the core of the book.",
    borough: "Bronx",
    neighborhood: "Mott Haven",
    studioName: "Mott Haven Ink",
    studioAddress: "2851 3rd Avenue, Bronx, NY 10455",
    yearsExperience: 8,
    styleIds: ["ornamental", "fine-line"],
    specialties: ["Ornamental jewelry", "Fine line anklets", "Sternum pieces"],
    startingPrice: 220,
    featured: false,
    verificationStatus: "approved",
    verificationNote: "Recently approved. First public month on Blackline.",
    license: license("NYC-TAT-61002", "Bronx studio permit verified October 2026."),
    closed: [1],
    booked: [],
    joinedAt: "2026-10-28",
    instagram: "@priyashah.line",
  },
  {
    id: "cass-nguyen",
    slug: "cass-nguyen",
    name: "Cass Nguyen",
    email: "cass.nguyen@blackline.demo",
    phone: "347-555-0133",
    photo: portraits.cass,
    bio: "Cass Nguyen works illustrative blackwork out of Jefferson Studio in Bushwick. Animals, objects, and the occasional weird portrait, drawn like a print and tattooed like one.",
    borough: "Brooklyn",
    neighborhood: "Bushwick",
    studioName: "Jefferson Studio",
    studioAddress: "82 Jefferson Street, Brooklyn, NY 11206",
    yearsExperience: 6,
    styleIds: ["illustrative", "blackwork"],
    specialties: ["Illustrative animals", "Object studies", "Graphic blackwork"],
    startingPrice: 190,
    featured: true,
    verificationStatus: "approved",
    verificationNote: "Approved. New Bushwick chair, November 2026.",
    license: license("NYC-TAT-70881", "Jefferson Studio permit current."),
    closed: [0, 1],
    booked: [],
    joinedAt: "2026-11-02",
    instagram: "@cassnguyen.ink",
  },
  {
    id: "river-alvarez",
    slug: "river-alvarez",
    name: "River Alvarez",
    email: "river.alvarez@blackline.demo",
    phone: "212-555-0166",
    photo: portraits.river,
    bio: "River Alvarez tattoos black-and-gray realism from a private room on Avenue A. Soft shading, memorial pieces, and cover-ups that need a calm hand.",
    borough: "Manhattan",
    neighborhood: "East Village",
    studioName: "Avenue A Private",
    studioAddress: "154 Avenue A, New York, NY 10009",
    yearsExperience: 12,
    styleIds: ["black-gray", "realism"],
    specialties: ["Black and gray", "Cover-ups", "Soft realism"],
    startingPrice: 300,
    featured: false,
    verificationStatus: "approved",
    verificationNote: "Approved. East Village private room.",
    license: license("NYC-TAT-28810", "Avenue A permit on file."),
    closed: [2],
    booked: [],
    joinedAt: "2024-09-01",
    instagram: "@avenuea.private",
  },
  {
    id: "mina-park",
    slug: "mina-park",
    name: "Mina Park",
    email: "mina.park@blackline.demo",
    phone: "718-555-0108",
    photo: portraits.mina,
    bio: "Mina Park is applying for a micro-realism chair in Long Island City. The portfolio is small on purpose: tiny botanicals and pet portraits meant to be read up close.",
    borough: "Queens",
    neighborhood: "Long Island City",
    studioName: "Vernon Room",
    studioAddress: "45-10 Vernon Boulevard, Queens, NY 11101",
    yearsExperience: 5,
    styleIds: ["micro-realism", "fine-line"],
    specialties: ["Micro botanicals", "Tiny pet portraits"],
    startingPrice: 250,
    featured: false,
    verificationStatus: "pending",
    verificationNote: "Application in review. Bloodborne certificate uploaded. Studio permit is still being matched.",
    license: license("NYC-TAT-PENDING", "Pending match on the Vernon Boulevard studio permit.", "2027-01-31"),
    closed: [0, 1],
    booked: [],
    joinedAt: "2026-11-06",
    instagram: "@minapark.micro",
  },
  {
    id: "drew-hale",
    slug: "drew-hale",
    name: "Drew Hale",
    email: "drew.hale@blackline.demo",
    phone: "347-555-0177",
    photo: portraits.drew,
    bio: "Drew Hale lettered and tattooed traditional out of Greenpoint. The account is suspended while a customer report is reviewed.",
    borough: "Brooklyn",
    neighborhood: "Greenpoint",
    studioName: "Franklin Lettering",
    studioAddress: "142 Franklin Street, Brooklyn, NY 11222",
    yearsExperience: 10,
    styleIds: ["lettering", "traditional"],
    specialties: ["Script lettering", "Traditional banners"],
    startingPrice: 160,
    featured: false,
    verificationStatus: "suspended",
    verificationNote: "Suspended after a customer report. Public booking is paused.",
    license: license("NYC-TAT-39002", "License is valid, but the public profile is suspended."),
    closed: [0],
    booked: [],
    joinedAt: "2024-06-18",
    instagram: "@franklin.lettering",
  },
  {
    id: "ellis-ward",
    slug: "ellis-ward",
    name: "Ellis Ward",
    email: "ellis.ward@blackline.demo",
    phone: "718-555-0121",
    photo: portraits.ellis,
    bio: "Ellis Ward applied with watercolor and illustrative work from Mott Haven. The application was rejected after the studio permit could not be verified.",
    borough: "Bronx",
    neighborhood: "Mott Haven",
    studioName: "Ward Studio",
    studioAddress: "415 E 138th Street, Bronx, NY 10454",
    yearsExperience: 4,
    styleIds: ["watercolor", "illustrative"],
    specialties: ["Watercolor florals", "Illustrative color"],
    startingPrice: 140,
    featured: false,
    verificationStatus: "rejected",
    verificationNote: "Rejected. Studio permit could not be matched to the listed address.",
    license: license("NYC-TAT-00000", "Permit number did not match Department of Health records.", "2026-12-01"),
    closed: [0, 1],
    booked: [],
    joinedAt: "2026-10-12",
    instagram: "@wardstudio.bx",
  },
];

type ListedArtist = Pick<
  ArtistInput,
  "slug" | "name" | "phone" | "photo" | "bio" | "borough" | "neighborhood" | "studioName" | "studioAddress" | "yearsExperience" | "styleIds" | "specialties" | "startingPrice" | "closed" | "joinedAt" | "instagram"
> & { licenseNumber: string };

function listed({ licenseNumber, ...artist }: ListedArtist): ArtistInput {
  return {
    ...artist,
    id: artist.slug,
    email: `${artist.slug.replace("-", ".")}@blackline.demo`,
    featured: false,
    verificationStatus: "approved",
    verificationNote: "License and studio permit matched. Approved for public booking.",
    license: license(licenseNumber, "License and studio permit verified."),
    booked: [],
  };
}

const MORE_ARTISTS: ArtistInput[] = [
  listed({
    slug: "tess-callahan",
    name: "Tess Callahan",
    phone: "718-555-0131",
    photo: portraits.tess,
    bio: "Tess Callahan tattoos micro botanicals and small pet portraits from a front room on Fifth Avenue. Most pieces fit inside a palm and are drawn from the client's own photos.",
    borough: "Brooklyn",
    neighborhood: "Park Slope",
    studioName: "Fifth Avenue Ink",
    studioAddress: "512 5th Avenue, Brooklyn, NY 11215",
    yearsExperience: 6,
    styleIds: ["fine-line", "micro-realism"],
    specialties: ["Micro botanicals", "Small pet portraits"],
    startingPrice: 200,
    closed: [0, 1],
    joinedAt: "2025-03-04",
    instagram: "@tess.fifthave",
    licenseNumber: "NYC-TAT-71204",
  }),
  listed({
    slug: "marco-ruiz",
    name: "Marco Ruiz",
    phone: "718-555-0144",
    photo: portraits.marco,
    bio: "Marco Ruiz letters script and black and gray roses in Jackson Heights. He grew up drawing on Roosevelt Avenue and still keeps a walk-in morning on Saturdays.",
    borough: "Queens",
    neighborhood: "Jackson Heights",
    studioName: "Roosevelt Line",
    studioAddress: "82-10 Roosevelt Avenue, Queens, NY 11372",
    yearsExperience: 8,
    styleIds: ["lettering", "black-gray"],
    specialties: ["Script names", "Black and gray roses"],
    startingPrice: 180,
    closed: [1, 2],
    joinedAt: "2025-01-22",
    instagram: "@marco.rooseveltline",
    licenseNumber: "NYC-TAT-71318",
  }),
  listed({
    slug: "alana-torres",
    name: "Alana Torres",
    phone: "347-555-0152",
    photo: portraits.alana,
    bio: "Alana Torres paints watercolor florals and illustrative birds off the Grand Concourse. She keeps a thin outline under the color so the piece still reads after it heals.",
    borough: "Bronx",
    neighborhood: "Fordham",
    studioName: "Concourse Color",
    studioAddress: "2530 Grand Concourse, Bronx, NY 10458",
    yearsExperience: 7,
    styleIds: ["watercolor", "illustrative"],
    specialties: ["Watercolor florals", "Illustrative birds"],
    startingPrice: 190,
    closed: [0, 1],
    joinedAt: "2025-06-10",
    instagram: "@alana.concourse",
    licenseNumber: "NYC-TAT-71422",
  }),
  listed({
    slug: "finn-doyle",
    name: "Finn Doyle",
    phone: "718-555-0163",
    photo: portraits.finn,
    bio: "Finn Doyle runs a flash wall in Greenpoint: swallows, panthers, daggers, and whatever he painted that week. Walk-ins pick from the wall and are usually out within the hour.",
    borough: "Brooklyn",
    neighborhood: "Greenpoint",
    studioName: "Manhattan Avenue Flash",
    studioAddress: "721 Manhattan Avenue, Brooklyn, NY 11222",
    yearsExperience: 5,
    styleIds: ["traditional"],
    specialties: ["Traditional flash", "Bold color"],
    startingPrice: 150,
    closed: [1, 2],
    joinedAt: "2025-08-19",
    instagram: "@finn.flashwall",
    licenseNumber: "NYC-TAT-71536",
  }),
  listed({
    slug: "omar-haddad",
    name: "Omar Haddad",
    phone: "212-555-0175",
    photo: portraits.omar,
    bio: "Omar Haddad tattoos portrait realism and cover-ups in Hell's Kitchen. He asks for the sharpest photo you have and will say when an old piece needs laser first.",
    borough: "Manhattan",
    neighborhood: "Hell's Kitchen",
    studioName: "Ninth Avenue Studio",
    studioAddress: "604 9th Avenue, New York, NY 10036",
    yearsExperience: 12,
    styleIds: ["realism", "black-gray"],
    specialties: ["Portrait realism", "Cover-ups"],
    startingPrice: 300,
    closed: [0, 1],
    joinedAt: "2024-11-02",
    instagram: "@omar.ninthave",
    licenseNumber: "NYC-TAT-71640",
  }),
  listed({
    slug: "viktor-lind",
    name: "Viktor Lind",
    phone: "347-555-0186",
    photo: portraits.viktor,
    bio: "Viktor Lind does heavy blackwork and blackout sleeves in Bushwick. Sessions are long and planned in stages so the skin gets time between passes.",
    borough: "Brooklyn",
    neighborhood: "Bushwick",
    studioName: "Knickerbocker Black",
    studioAddress: "302 Knickerbocker Avenue, Brooklyn, NY 11237",
    yearsExperience: 14,
    styleIds: ["blackwork", "geometric"],
    specialties: ["Heavy blackwork", "Blackout sleeves"],
    startingPrice: 250,
    closed: [0, 6],
    joinedAt: "2024-09-14",
    instagram: "@viktor.knickerbocker",
    licenseNumber: "NYC-TAT-71752",
  }),
  listed({
    slug: "elena-marsh",
    name: "Elena Marsh",
    phone: "212-555-0193",
    photo: portraits.elena,
    bio: "Elena Marsh tattoos delicate script and ornamental rings on Bleecker Street. She stencils twice, once seated and once standing, before a line goes in.",
    borough: "Manhattan",
    neighborhood: "West Village",
    studioName: "Bleecker Fine Line",
    studioAddress: "354 Bleecker Street, New York, NY 10014",
    yearsExperience: 6,
    styleIds: ["fine-line", "ornamental"],
    specialties: ["Delicate script", "Ornamental rings"],
    startingPrice: 220,
    closed: [0, 1],
    joinedAt: "2025-02-27",
    instagram: "@elena.bleecker",
    licenseNumber: "NYC-TAT-71866",
  }),
  listed({
    slug: "noor-aziz",
    name: "Noor Aziz",
    phone: "718-555-0207",
    photo: portraits.noor,
    bio: "Noor Aziz works in micro realism and single-needle shading in Astoria. She will turn a portrait down if it needs more room than the placement allows.",
    borough: "Queens",
    neighborhood: "Astoria",
    studioName: "Steinway Studio",
    studioAddress: "31-14 Steinway Street, Queens, NY 11103",
    yearsExperience: 5,
    styleIds: ["micro-realism", "fine-line"],
    specialties: ["Tiny portraits", "Single-needle shading"],
    startingPrice: 210,
    closed: [1, 2],
    joinedAt: "2025-07-08",
    instagram: "@noor.steinway",
    licenseNumber: "NYC-TAT-71970",
  }),
  listed({
    slug: "ivy-sinclair",
    name: "Ivy Sinclair",
    phone: "718-555-0219",
    photo: portraits.ivy,
    bio: "Ivy Sinclair draws botanical illustration and moon pieces near the Stapleton ferry. Most clients come over from Manhattan for a single afternoon sitting.",
    borough: "Staten Island",
    neighborhood: "Stapleton",
    studioName: "Bay Street Tattoo",
    studioAddress: "256 Bay Street, Staten Island, NY 10301",
    yearsExperience: 4,
    styleIds: ["illustrative", "fine-line"],
    specialties: ["Botanical illustration", "Moon and star pieces"],
    startingPrice: 160,
    closed: [0, 1],
    joinedAt: "2025-10-01",
    instagram: "@ivy.baystreet",
    licenseNumber: "NYC-TAT-72084",
  }),
  listed({
    slug: "hana-kim",
    name: "Hana Kim",
    phone: "212-555-0228",
    photo: portraits.hana,
    bio: "Hana Kim plans Japanese panels and black and gray koi from a third-floor room in Koreatown. Large work is booked as a series, with the composition drawn on the body first.",
    borough: "Manhattan",
    neighborhood: "Koreatown",
    studioName: "32nd Street Atelier",
    studioAddress: "2 W 32nd Street, New York, NY 10001",
    yearsExperience: 9,
    styleIds: ["japanese", "black-gray"],
    specialties: ["Japanese panels", "Black and gray koi"],
    startingPrice: 280,
    closed: [0, 1],
    joinedAt: "2024-12-12",
    instagram: "@hana.32nd",
    licenseNumber: "NYC-TAT-72198",
  }),
  listed({
    slug: "diego-ramos",
    name: "Diego Ramos",
    phone: "212-555-0236",
    photo: portraits.diego,
    bio: "Diego Ramos letters script sleeves and traditional roses in Washington Heights. He draws every name by hand so no two pieces share a font.",
    borough: "Manhattan",
    neighborhood: "Washington Heights",
    studioName: "Heights Ink",
    studioAddress: "4140 Broadway, New York, NY 10033",
    yearsExperience: 10,
    styleIds: ["lettering", "traditional"],
    specialties: ["Script sleeves", "Traditional roses"],
    startingPrice: 170,
    closed: [1, 2],
    joinedAt: "2025-04-15",
    instagram: "@diego.heights",
    licenseNumber: "NYC-TAT-72302",
  }),
  listed({
    slug: "mei-lin",
    name: "Mei Lin",
    phone: "212-555-0247",
    photo: portraits.mei,
    bio: "Mei Lin builds mandalas and sacred geometry on Mott Street. Every pattern is measured to the limb so the repeats meet cleanly on the far side.",
    borough: "Manhattan",
    neighborhood: "Chinatown",
    studioName: "Mott Street Studio",
    studioAddress: "68 Mott Street, New York, NY 10013",
    yearsExperience: 8,
    styleIds: ["geometric", "ornamental"],
    specialties: ["Mandala work", "Sacred geometry"],
    startingPrice: 230,
    closed: [0, 1],
    joinedAt: "2025-05-20",
    instagram: "@mei.mottstreet",
    licenseNumber: "NYC-TAT-72416",
  }),
  listed({
    slug: "rosie-gallagher",
    name: "Rosie Gallagher",
    phone: "718-555-0258",
    photo: portraits.rosie,
    bio: "Rosie Gallagher paints pin-up flash and neo-traditional animals in Red Hook. Her wall changes every month, and the old sheets go up for walk-ins.",
    borough: "Brooklyn",
    neighborhood: "Red Hook",
    studioName: "Van Brunt Tattoo",
    studioAddress: "381 Van Brunt Street, Brooklyn, NY 11231",
    yearsExperience: 7,
    styleIds: ["traditional", "illustrative"],
    specialties: ["Pin-up flash", "Neo-traditional animals"],
    startingPrice: 180,
    closed: [1, 2],
    joinedAt: "2025-09-03",
    instagram: "@rosie.vanbrunt",
    licenseNumber: "NYC-TAT-72520",
  }),
  listed({
    slug: "kofi-mensah",
    name: "Kofi Mensah",
    phone: "347-555-0264",
    photo: portraits.kofi,
    bio: "Kofi Mensah tattoos black and gray realism in Crown Heights, with years of practice on deeper skin tones. He adjusts contrast and spacing so portraits stay readable as they heal.",
    borough: "Brooklyn",
    neighborhood: "Crown Heights",
    studioName: "Franklin Avenue Studio",
    studioAddress: "765 Franklin Avenue, Brooklyn, NY 11238",
    yearsExperience: 9,
    styleIds: ["black-gray", "realism"],
    specialties: ["Portraits on deeper skin tones", "Black and gray realism"],
    startingPrice: 260,
    closed: [0, 1],
    joinedAt: "2025-01-09",
    instagram: "@kofi.franklinave",
    licenseNumber: "NYC-TAT-72634",
  }),
  listed({
    slug: "adrian-vale",
    name: "Adrian Vale",
    phone: "718-555-0273",
    photo: portraits.adrian,
    bio: "Adrian Vale draws dark illustrative and etching-style blackwork in Ridgewood. Pieces look like old engravings, with fine cross-hatching instead of soft shading.",
    borough: "Queens",
    neighborhood: "Ridgewood",
    studioName: "Myrtle Avenue Ink",
    studioAddress: "56-12 Myrtle Avenue, Queens, NY 11385",
    yearsExperience: 11,
    styleIds: ["blackwork", "illustrative"],
    specialties: ["Dark illustrative", "Etching-style blackwork"],
    startingPrice: 240,
    closed: [0, 6],
    joinedAt: "2024-10-21",
    instagram: "@adrian.myrtle",
    licenseNumber: "NYC-TAT-72748",
  }),
];

function cancellationFor(id: string): Artist["cancellation"] {
  if (id === "nova-reyes") {
    return cancellationPolicyFor({
      noticeHours: 48,
      lateRule: "keep_deposit",
      keepPercent: 50,
      guidelines: "Cancel at least 48 hours before the sitting for a full deposit refund. Inside that window the deposit stays with me, because the chair was held for you.",
    });
  }
  if (id === "hana-kim") {
    return cancellationPolicyFor({
      noticeHours: 24,
      lateRule: "keep_percent",
      keepPercent: 50,
      guidelines: "Cancel at least 24 hours ahead for a full deposit refund. A later cancellation keeps half the deposit and refunds the rest.",
    });
  }
  if (id === "julian-cho") {
    return cancellationPolicyFor({
      noticeHours: 48,
      lateRule: "full_refund",
      keepPercent: 50,
      guidelines: "Give 48 hours' notice when you can. The deposit is refunded in full even if the cancellation is later than that.",
    });
  }
  const variant = id.length % 3;
  if (variant === 1) {
    return cancellationPolicyFor({
      noticeHours: 24,
      lateRule: "keep_percent",
      keepPercent: 50,
      guidelines: "Cancel at least 24 hours before the appointment for a full deposit refund. Inside that window, half the deposit stays with the artist.",
    });
  }
  if (variant === 2) {
    return cancellationPolicyFor({
      noticeHours: 48,
      lateRule: "full_refund",
      keepPercent: 50,
      guidelines: "48 hours' notice is appreciated. The deposit is refunded in full whenever you cancel before the sitting.",
    });
  }
  return cancellationPolicyFor({
    noticeHours: 48,
    lateRule: "keep_deposit",
    keepPercent: 50,
    guidelines: "Cancel at least 48 hours before the appointment for a full deposit refund. A later cancellation keeps the deposit with the artist.",
  });
}

function toArtist(input: ArtistInput): Artist {
  return {
    id: input.id,
    slug: input.slug,
    name: input.name,
    email: input.email,
    phone: input.phone,
    photo: input.photo,
    bio: input.bio,
    borough: input.borough,
    neighborhood: input.neighborhood,
    studioName: input.studioName,
    studioAddress: input.studioAddress,
    yearsExperience: input.yearsExperience,
    styleIds: input.styleIds,
    specialties: input.specialties,
    startingPrice: input.startingPrice,
    rating: 0,
    reviewCount: 0,
    featured: input.featured,
    verificationStatus: input.verificationStatus,
    verificationNote: input.verificationNote,
    license: input.license,
    workingHours: hours(input.closed),
    availability: availability(input.closed, input.booked, input.name.length),
    joinedAt: input.joinedAt,
    instagram: input.instagram,
    socials: socialsFor(input.id === "nova-reyes"
      ? { instagram: input.instagram, tiktok: "@novareyes.ink", facebook: "NovaReyesInk", linkedin: "in/nova-reyes" }
      : { instagram: input.instagram }),
    shopIds: input.id === "nova-reyes" ? ["atelier-north"] : input.id === "sage-okonkwo" ? ["30th-avenue-studio"] : [],
    cancellation: cancellationFor(input.id),
  };
}

const STYLE_COPY: Record<string, string> = {
  "fine-line": "Single-needle line, drawn to the scale of the placement.",
  blackwork: "Solid black, ornamental or graphic, with time left for saturation.",
  traditional: "Bold American traditional with limited color and heavy line.",
  japanese: "Japanese composition planned across sessions.",
  realism: "Realism from a usable photograph, usually more than one sitting.",
  geometric: "Measured geometric work that has to line up when you move.",
  ornamental: "Repeating ornamental line, often jewelry-like.",
  illustrative: "Illustrative drawing tattooed with print-like contrast.",
  lettering: "Lettering drawn to stay readable as it heals.",
  "black-gray": "Black and gray shading, soft edges, longer sessions.",
  "micro-realism": "Very small realism meant to be read up close.",
  watercolor: "Color work with soft edges. Not offered by every studio.",
};

function servicesFor(artist: Artist): Service[] {
  const blurb = STYLE_COPY[artist.styleIds[0]] ?? "Custom work drawn for the placement.";
  return [
    {
      id: `svc-${artist.id}-consult`,
      artistId: artist.id,
      name: "Consultation",
      description: `Thirty minutes at ${artist.studioName} to review references, placement, and whether the idea should be tattooed. The consult fee is credited if you book.`,
      styleIds: artist.styleIds,
      minPrice: 60,
      maxPrice: 80,
      durationMinutes: 30,
      customDesign: true,
    },
    {
      id: `svc-${artist.id}-small`,
      artistId: artist.id,
      name: "Small piece",
      description: `${blurb} Typically one sitting at ${artist.studioName}.`,
      styleIds: artist.styleIds.slice(0, 2),
      minPrice: artist.startingPrice,
      maxPrice: artist.startingPrice + 160,
      durationMinutes: 150,
      customDesign: true,
    },
    {
      id: `svc-${artist.id}-custom`,
      artistId: artist.id,
      name: "Custom session",
      description: `A half-day custom session with ${artist.name.split(" ")[0]}. Drawing is sent before the appointment when the schedule allows.`,
      styleIds: artist.styleIds,
      minPrice: artist.startingPrice + 220,
      maxPrice: artist.startingPrice + 1400,
      durationMinutes: 240,
      customDesign: true,
    },
  ];
}

const PIECES: Record<string, Array<[string, string, string]>> = {
  "nova-reyes": [
    ["Olive branch, inner forearm", "Four-inch fine line, healed six weeks. Stem follows the arm instead of sitting flat.", "Floral"],
    ["Ornamental anklet", "Repeating leaf band drawn to clear a boot line.", "Ornament"],
    ["Sternum chain", "Fine ornamental drop, single sitting, no shading.", "Ornament"],
    ["Fine line moth", "Black line only, placed high on the shoulder blade.", "Fauna"],
  ],
  "julian-cho": [
    ["Wind bars and peony", "Start of a half sleeve. Background left open for a later session.", "Japanese"],
    ["Traditional swallow", "Flash from the Orchard Street wall, one hour, bold color.", "Traditional flash"],
    ["Back piece map", "Outline day for a full back. Waves blocked in, figures still pencil.", "Japanese"],
  ],
  "amara-blake": [
    ["Portrait, three-quarter", "Black and gray from a 1970s photograph. Two sessions.", "Portrait"],
    ["Dog, inner bicep", "Pet portrait kept small enough to read across a room.", "Portrait"],
    ["Memorial hands", "Soft realism, ribs, healed and settled.", "Portrait"],
  ],
  "sage-okonkwo": [
    ["Forearm band", "Measured geometric band, negative space left on purpose.", "Geometric"],
    ["Dotwork panel", "Knee to mid-calf panel. Symmetry checked standing, not sitting.", "Geometric"],
    ["Blackwork cuff", "Solid cuff with a hairline gap so it can be extended later.", "Blackwork"],
  ],
  "leo-marino": [
    ["Harbor rose", "Traditional rose and banner, Staten Island flash sheet.", "Traditional flash"],
    ["Banner lettering", "A family name in a banner. Drawn heavy so it stays readable.", "Script"],
    ["Dagger cover-up", "Old faded dagger covered with a larger traditional eagle.", "Cover-up"],
  ],
  "priya-shah": [
    ["Jewelry anklet", "Ornamental chain that stops before the shoe line.", "Ornament"],
    ["Sternum pendant", "Fine line pendant, no color, one sitting.", "Ornament"],
    ["Wrist lace", "Narrow lace band, both wrists, mirrored.", "Ornament"],
  ],
  "cass-nguyen": [
    ["Snake study", "Illustrative snake wrapping the forearm, black only.", "Fauna"],
    ["Matchbox", "Small object study on the calf, printed like a woodcut.", "Fauna"],
    ["Cat portrait, graphic", "Not realism — a graphic cat with heavy black.", "Portrait"],
  ],
  "river-alvarez": [
    ["Moth, black and gray", "Soft shading, upper arm, one long sitting.", "Fauna"],
    ["Cover-up, shoulder", "Old color script softened under black and gray flowers.", "Cover-up"],
    ["Clouds, thigh", "Background clouds for a later figure.", "Blackwork"],
  ],
  "mina-park": [
    ["Tiny fern", "Micro botanical, about an inch, inner wrist.", "Floral"],
    ["Pet eye", "A single eye from a reference photo, very small.", "Portrait"],
    ["Seed pod", "Fine line pod behind the ear.", "Floral"],
  ],
  "drew-hale": [
    ["Script on the ribs", "Lettering sample from before the account was suspended.", "Script"],
    ["Traditional banner", "Banner flash, bold and short.", "Traditional flash"],
  ],
  "ellis-ward": [
    ["Watercolor poppy", "Color study submitted with the rejected application.", "Floral"],
    ["Illustrative koi", "Color koi, not Japanese traditional.", "Fauna"],
  ],
  "tess-callahan": [
    ["Lavender sprig", "Micro botanical on the inner wrist, about an inch tall.", "Floral"],
    ["Terrier portrait", "A small pet portrait from the owner's phone photo.", "Portrait"],
    ["Wildflower trio", "Three stems on the ankle, single needle.", "Floral"],
  ],
  "marco-ruiz": [
    ["Mother's name", "Script across the forearm, drawn by hand.", "Script"],
    ["Black and gray rose", "Soft shading, upper arm, one sitting.", "Floral"],
    ["Banner date", "A date in a ribbon on the chest.", "Script"],
  ],
  "alana-torres": [
    ["Watercolor peony", "Color wash with a thin outline underneath.", "Floral"],
    ["Hummingbird", "Illustrative bird on the shoulder blade.", "Fauna"],
    ["Iris study", "Soft color on the forearm, healed three months.", "Floral"],
  ],
  "finn-doyle": [
    ["Panther head", "Flash from the wall, one hour, bold color.", "Traditional flash"],
    ["Swallow pair", "Matching swallows on the collarbones.", "Traditional flash"],
    ["Dagger and rose", "Classic flash on the calf.", "Traditional flash"],
  ],
  "omar-haddad": [
    ["Grandfather portrait", "Realism from a 1960s photograph, two sessions.", "Portrait"],
    ["Script cover-up", "Old name covered with black and gray flowers.", "Cover-up"],
    ["Lion, forearm", "Black and gray realism, one long sitting.", "Fauna"],
  ],
  "viktor-lind": [
    ["Blackout sleeve", "Full sleeve in solid black, done in three passes.", "Blackwork"],
    ["Geometric chest plate", "Measured panels across the chest.", "Geometric"],
    ["Negative space band", "Wide band with a pattern left in skin.", "Blackwork"],
  ],
  "elena-marsh": [
    ["Finger rings", "Thin ornamental bands on two fingers.", "Ornament"],
    ["Collarbone script", "A single line of delicate script.", "Script"],
    ["Ear vine", "Fine vine tracing behind the ear.", "Floral"],
  ],
  "noor-aziz": [
    ["Tiny eye", "A micro realism eye, under an inch.", "Portrait"],
    ["Bee, inner arm", "Single-needle shading, very small.", "Fauna"],
    ["Pressed flower", "Micro realism bloom on the wrist.", "Floral"],
  ],
  "ivy-sinclair": [
    ["Moon phases", "Seven phases down the spine.", "Blackwork"],
    ["Fern frond", "Botanical illustration on the ribs.", "Floral"],
    ["Star cluster", "Small illustrative stars on the ankle.", "Ornament"],
  ],
  "hana-kim": [
    ["Koi half sleeve", "Black and gray koi with wind bars.", "Japanese"],
    ["Chrysanthemum panel", "Panel on the thigh, planned as a series.", "Japanese"],
    ["Wave study", "Background waves for a later back piece.", "Japanese"],
  ],
  "diego-ramos": [
    ["Script sleeve", "Family names wrapped around the forearm.", "Script"],
    ["Traditional rose", "Bold rose and leaves on the hand.", "Traditional flash"],
    ["Neck lettering", "Single word, hand drawn.", "Script"],
  ],
  "mei-lin": [
    ["Elbow mandala", "Centered on the joint so it moves cleanly.", "Geometric"],
    ["Sacred geometry spine", "Measured pattern down the back.", "Geometric"],
    ["Ornamental cuff", "Repeating motif around the wrist.", "Ornament"],
  ],
  "rosie-gallagher": [
    ["Pin-up, calf", "Classic pin-up from the monthly flash sheet.", "Traditional flash"],
    ["Neo-traditional fox", "Bold animal with soft color.", "Fauna"],
    ["Cherry pair", "Small flash piece, walk-in.", "Traditional flash"],
  ],
  "kofi-mensah": [
    ["Father portrait", "Black and gray realism with added contrast for healing.", "Portrait"],
    ["Hands in prayer", "Realism on the forearm, one sitting.", "Portrait"],
    ["Owl, shoulder", "Soft black and gray feathers.", "Fauna"],
  ],
  "adrian-vale": [
    ["Engraved raven", "Etching-style cross-hatching on the forearm.", "Fauna"],
    ["Anatomical heart", "Dark illustrative piece on the chest.", "Blackwork"],
    ["Skull and moth", "Old engraving look on the thigh.", "Blackwork"],
  ],
};

function portfolioFor(artist: Artist, offset: number): PortfolioItem[] {
  return (PIECES[artist.id] ?? []).map(([title, description, category], index) => ({
    id: `pf-${artist.id}-${index}`,
    artistId: artist.id,
    image: workAt(offset + index, 1400),
    title,
    description,
    category,
    styleId: artist.styleIds[index % artist.styleIds.length],
    kind: "work",
  }));
}

const FLASH: Record<string, Array<[string, string, string, number, boolean]>> = {
  "nova-reyes": [
    ["Olive sprig", "Open flash for the inner arm, tattooed as drawn.", "Floral", 180, true],
    ["Fine-line moth", "Small moth from the current sheet. Sternum or ankle.", "Fauna", 220, true],
  ],
  "finn-doyle": [
    ["Panther head sheet", "Bold panther from this week's wall. One hour.", "Traditional flash", 160, true],
    ["Swallow pair", "Matching swallows, tattooed as drawn.", "Traditional flash", 200, false],
    ["Dagger banner", "Classic dagger and banner for the calf or forearm.", "Traditional flash", 180, true],
  ],
  "rosie-gallagher": [
    ["Cherry pair", "Two cherries and leaves, ankle or wrist.", "Traditional flash", 150, true],
    ["Pin-up card", "Monthly pin-up sheet. Placement is discussed before the stencil.", "Traditional flash", 320, true],
  ],
};

function flashFor(artist: Artist, offset: number): PortfolioItem[] {
  return (FLASH[artist.id] ?? []).map(([title, description, category, price, available], index) => ({
    id: `pf-flash-${artist.id}-${index}`,
    artistId: artist.id,
    image: workAt(offset + 40 + index, 1100),
    title,
    description,
    category,
    styleId: artist.styleIds[index % artist.styleIds.length],
    kind: "flash",
    price,
    available,
  }));
}

function buildStyles(): TattooStyle[] {
  const rows: Array<[string, string, string, string]> = [
    ["fine-line", "Fine line", "Single needle work, florals, and small ornamental drawings.", "Fine line is tattooed with a single needle or a very small grouping. The drawing stays thin, so scale and placement decide whether it reads: a stem that follows the arm holds up better than a stamp. It heals lighter than it looks on day one, which is why these artists draw for the body rather than pull a design off a flash sheet."],
    ["blackwork", "Blackwork", "Solid black, ornamental, and graphic coverage.", "Blackwork uses solid black, bold negative space, and repeating ornament. Coverage can be a band, a panel, or a large field. The piece is planned so the black stays even and the skin left open still reads as part of the drawing."],
    ["traditional", "Traditional", "American traditional: heavy line, limited palette, readable shapes.", "American traditional is built from heavy outlines, a small set of colors, and shapes that stay readable across a room. Roses, daggers, swallows, and banners come from the flash wall, then get scaled to the placement."],
    ["japanese", "Japanese", "Sleeves, backs, and compositions built over several sessions.", "Japanese tattooing is composed as a sleeve, a back, or a panel that has to hold together over several sessions. Background, wind, and flowers are drawn around the subject so the piece grows instead of stacking unrelated pictures."],
    ["realism", "Realism", "Portrait and pet work from photographs that can actually be tattooed.", "Realism is portrait and pet work taken from photographs that can survive skin. These artists talk about size, contrast, and what a face will look like healed before they agree to tattoo it."],
    ["geometric", "Geometric", "Bands, panels, and measured repeating structures.", "Geometric work is measured. Bands, panels, and repeating structures are drawn to the limb so the pattern meets itself and the spacing stays even."],
    ["ornamental", "Ornamental", "Jewelry-like line, lace, and repeating motifs.", "Ornamental tattooing treats line like jewelry: lace, chains, leaves, and repeating motifs scaled to a wrist, an ankle, or a sternum. Most of it is black, and the drawing is made for that exact placement."],
    ["illustrative", "Illustrative", "Drawn imagery with print-like contrast.", "Illustrative tattoos look drawn. Contrast is closer to a print than to a photograph, with animals, objects, and scenes that do not pretend to be a photo."],
    ["lettering", "Lettering", "Script and banners composed to heal cleanly.", "Lettering is script, serif, and banners composed so the words stay readable after they heal. Spacing, baseline, and where the text bends on the body are decided before the stencil goes on."],
    ["black-gray", "Black & gray", "Soft shading, memorial work, and cover-ups.", "Black and gray uses soft shading instead of color. It covers memorial portraits, animals, and cover-ups where a limited palette has to sit over older work."],
    ["micro-realism", "Micro realism", "Very small realism and botanicals.", "Micro realism is very small realism and botanicals. The limit is what a needle can still read at that size, so these artists will turn down a portrait that needs to be larger."],
    ["watercolor", "Watercolor", "Color with soft edges. Fewer artists take it.", "Watercolor uses color with soft edges and less outline. Fewer artists on the index take it, because the color has to be placed where it can heal without a hard border holding it in."],
  ];
  return rows.map(([id, name, description, about], index) => ({
    id,
    name,
    slug: id,
    description,
    about,
    image: workAt(index, 1200),
  }));
}

function buildCategories(): Category[] {
  return [
    ["Floral", "Botanicals, branches, and arrangements."],
    ["Fauna", "Animals, insects, and birds."],
    ["Script", "Lettering and short passages."],
    ["Ornament", "Bands, jewelry, and repeating line."],
    ["Portrait", "People and pets."],
    ["Geometric", "Measured pattern and blackwork structure."],
    ["Traditional flash", "Sheet-style traditional designs."],
    ["Japanese", "Japanese composition and background."],
    ["Blackwork", "Solid black and graphic coverage."],
    ["Cover-up", "Work designed over an existing tattoo."],
  ].map(([name, description]) => ({
    id: name.toLowerCase().replace(/[^a-z]+/g, "-"),
    name,
    description,
  }));
}

const CUSTOMERS: Customer[] = ([
  {
    id: "maya-chen",
    name: "Maya Chen",
    email: "customer@demo.com",
    phone: "347-555-0148",
    borough: "Brooklyn",
    neighborhood: "Greenpoint",
    photo: portraits.maya,
    bio: "Product designer in Greenpoint. Collecting fine line and the occasional larger piece. Usually books a consult before committing to placement.",
    status: "active",
    joinedAt: "2025-04-02",
  },
  {
    id: "jordan-ellis",
    name: "Jordan Ellis",
    email: "jordan.ellis@blackline.demo",
    phone: "212-555-0130",
    borough: "Manhattan",
    neighborhood: "Chelsea",
    photo: portraits.jordan,
    bio: "Looking for a small collarbone piece and trying not to rush the lettering.",
    status: "active",
    joinedAt: "2025-09-14",
  },
  {
    id: "samira-patel",
    name: "Samira Patel",
    email: "samira.patel@blackline.demo",
    phone: "718-555-0119",
    borough: "Queens",
    neighborhood: "Astoria",
    photo: portraits.samira,
    bio: "Walks to work and wants an anklet that survives shoes.",
    status: "active",
    joinedAt: "2025-06-21",
  },
  {
    id: "owen-brooks",
    name: "Owen Brooks",
    email: "owen.brooks@blackline.demo",
    phone: "347-555-0182",
    borough: "Brooklyn",
    neighborhood: "Park Slope",
    photo: portraits.owen,
    bio: "Booking a blackwork band and keeping the week after clear.",
    status: "active",
    joinedAt: "2024-12-03",
  },
  {
    id: "lila-nguyen",
    name: "Lila Nguyen",
    email: "lila.nguyen@blackline.demo",
    phone: "212-555-0190",
    borough: "Manhattan",
    neighborhood: "West Village",
    photo: portraits.lila,
    bio: "Has a healed fern from Nova and a declined moth request with River.",
    status: "active",
    joinedAt: "2024-07-19",
  },
  {
    id: "chris-delgado",
    name: "Chris Delgado",
    email: "chris.delgado@blackline.demo",
    phone: "718-555-0155",
    borough: "Bronx",
    neighborhood: "Riverdale",
    photo: portraits.chris,
    bio: "Account suspended after repeated missed appointment fees.",
    status: "suspended",
    joinedAt: "2025-02-08",
  },
] satisfies Array<Omit<Customer, "socials">>).map((customer) => ({
  ...customer,
  socials: socialsFor(customer.id === "maya-chen" ? { instagram: "@mayachen.design", tiktok: "@mayachen" } : {}),
}));

const CUSTOMER_POSTS: SocialPost[] = [
  {
    id: "post-maya-olive",
    authorRole: "customer" as const,
    authorId: "maya-chen",
    customerId: "maya-chen",
    artistId: "nova-reyes",
    taggedArtistIds: ["nova-reyes"],
    image: workAt(16, 1400),
    caption: "Healed fine-line olive branch. Nova kept the line soft and let the spacing breathe.",
    placement: "Forearm",
    hashtags: ["fineline", "olivebranch", "nyctattoo", "healed"],
    likes: [{ role: "customer", userId: "samira-patel" }],
    comments: [
      { id: "comment-maya-1", role: "customer", userId: "jordan-ellis", body: "The fine-line detail healed so beautifully.", createdAt: "2026-11-10T19:00:00Z" },
    ],
    createdAt: "2026-11-10T18:30:00Z",
    status: "published" as const,
  },
  {
    id: "post-samira-anklet",
    authorRole: "customer" as const,
    authorId: "samira-patel",
    customerId: "samira-patel",
    artistId: "nova-reyes",
    taggedArtistIds: ["nova-reyes"],
    image: workAt(23, 1400),
    caption: "The anklet is still settling in, but I love how it follows the ankle.",
    placement: "Ankle",
    hashtags: ["ornamental", "anklet", "firsttattoo", "healed"],
    likes: [{ role: "customer", userId: "maya-chen" }, { role: "artist", userId: "nova-reyes" }],
    comments: [
      { id: "comment-samira-1", role: "customer", userId: "maya-chen", body: "Love how it wraps around the ankle.", createdAt: "2026-11-09T09:15:00Z" },
    ],
    createdAt: "2026-11-08T20:10:00Z",
    status: "published" as const,
  },
  {
    id: "post-jordan-blackwork",
    authorRole: "customer" as const,
    authorId: "jordan-ellis",
    customerId: "jordan-ellis",
    artistId: "sage-okonkwo",
    taggedArtistIds: ["sage-okonkwo"],
    image: workAt(29, 1400),
    caption: "First sitting for the geometric shoulder panel. Already measuring the next session.",
    placement: "Shoulder",
    hashtags: ["geometric", "blackwork", "workinprogress", "brooklyn"],
    likes: [{ role: "customer", userId: "samira-patel" }],
    comments: [],
    createdAt: "2026-11-07T16:45:00Z",
    status: "published" as const,
  },
  {
    id: "post-nova-collaboration",
    authorRole: "artist" as const,
    authorId: "nova-reyes",
    taggedArtistIds: ["priya-shah"],
    artistId: "nova-reyes",
    image: workAt(18, 1400),
    caption: "A collaborative ornamental floral piece. Priya brought the linework, Nova finished the fine-line detail.",
    placement: "Back",
    hashtags: ["collaboration", "ornamental", "fineline", "artistcredit"],
    likes: [{ role: "artist", userId: "priya-shah" }, { role: "customer", userId: "maya-chen" }],
    comments: [
      { id: "comment-nova-1", role: "artist", userId: "priya-shah", body: "A great collaboration from start to finish.", createdAt: "2026-11-11T16:00:00Z" },
    ],
    createdAt: "2026-11-11T15:20:00Z",
    status: "published" as const,
  },
  {
    id: "post-atelier-north",
    authorRole: "shop" as const,
    authorId: "atelier-north",
    taggedArtistIds: ["nova-reyes"],
    image: workAt(20, 1400),
    caption: "Open studio night at Atelier North. Nova is booking fine-line appointments from the Williamsburg room.",
    placement: "",
    hashtags: ["williamsburg", "studio", "fineline"],
    likes: [{ role: "customer", userId: "maya-chen" }],
    comments: [],
    createdAt: "2026-11-12T15:00:00Z",
    status: "published" as const,
  },
];

function event(at: string, status: Booking["status"], note: string, actor: Booking["history"][number]["actor"]) {
  return { at, status, note, actor };
}

function makeBooking(input: Booking): Booking {
  return input;
}

function paid(bookingId: string, customerId: string, artistId: string, quote: number, deposit: number, at: string, note: string): Transaction {
  const split = depositSplit(quote, deposit, COMMISSION);
  return {
    id: `tx-${bookingId}-deposit`,
    bookingId,
    customerId,
    artistId,
    type: "deposit",
    amount: split.amount,
    commission: split.commission,
    artistNet: split.artistNet,
    createdAt: at,
    note,
  };
}

function settled(bookingId: string, customerId: string, artistId: string, quote: number, deposit: number, at: string): Transaction {
  const split = balanceSplit(quote, deposit, COMMISSION);
  return {
    id: `tx-${bookingId}-balance`,
    bookingId,
    customerId,
    artistId,
    type: "balance",
    amount: split.amount,
    commission: split.commission,
    artistNet: split.artistNet,
    createdAt: at,
    note: "Remaining balance settled at the appointment.",
  };
}

interface MayaRequest {
  artistId: string;
  service: "small" | "custom" | null;
  serviceName: string;
  idea: string;
  placement: string;
  size: string;
  date: string;
  time: string;
  budget: number;
  quote: number | null;
  status: "pending" | "confirmed" | "completed" | "cancelled" | "declined";
  createdAt: string;
  note?: string;
}

const MORE_MAYA_REQUESTS: MayaRequest[] = [
  { artistId: "tess-callahan", service: "small", serviceName: "Small piece", idea: "A micro lavender sprig on the inner wrist, about an inch tall.", placement: "Wrist", size: "Tiny (under 2 in)", date: "2026-11-21", time: "14:00", budget: 260, quote: 260, status: "confirmed", createdAt: "2026-10-28T15:00:00Z" },
  { artistId: "elena-marsh", service: "small", serviceName: "Small piece", idea: "Two thin ornamental rings on my index and middle fingers.", placement: "Hand", size: "Tiny (under 2 in)", date: "2026-11-25", time: "15:30", budget: 240, quote: 240, status: "confirmed", createdAt: "2026-10-30T13:00:00Z" },
  { artistId: "hana-kim", service: "custom", serviceName: "Custom session", idea: "First session of a black and gray koi half sleeve on the right arm.", placement: "Upper arm", size: "Full sleeve or back", date: "2026-12-05", time: "11:00", budget: 900, quote: 900, status: "confirmed", createdAt: "2026-11-02T16:00:00Z" },
  { artistId: "ivy-sinclair", service: "small", serviceName: "Small piece", idea: "Moon phases running down the back of my neck.", placement: "Neck", size: "Small (2–4 in)", date: "2026-12-12", time: "12:30", budget: 220, quote: 220, status: "confirmed", createdAt: "2026-11-04T14:00:00Z" },
  { artistId: "omar-haddad", service: "custom", serviceName: "Custom session", idea: "Black and gray portrait of my grandfather from a 1960s photograph, on the forearm.", placement: "Forearm", size: "Medium (4–7 in)", date: "2026-12-08", time: "12:30", budget: 700, quote: null, status: "pending", createdAt: "2026-11-09T11:00:00Z" },
  { artistId: "alana-torres", service: "small", serviceName: "Small piece", idea: "A watercolor iris on the shoulder blade with a thin outline.", placement: "Shoulder", size: "Small (2–4 in)", date: "2026-12-15", time: "15:30", budget: 300, quote: null, status: "pending", createdAt: "2026-11-09T17:30:00Z" },
  { artistId: "marco-ruiz", service: "small", serviceName: "Small piece", idea: "My mother's name in script across the forearm.", placement: "Forearm", size: "Small (2–4 in)", date: "2026-08-15", time: "14:00", budget: 220, quote: 220, status: "completed", createdAt: "2026-07-30T15:00:00Z" },
  { artistId: "noor-aziz", service: "small", serviceName: "Small piece", idea: "A tiny bee on the inner arm with single-needle shading.", placement: "Upper arm", size: "Tiny (under 2 in)", date: "2026-09-05", time: "12:30", budget: 240, quote: 240, status: "completed", createdAt: "2026-08-20T13:00:00Z" },
  { artistId: "finn-doyle", service: "small", serviceName: "Small piece", idea: "A swallow off the flash wall, on the collarbone.", placement: "Collarbone", size: "Small (2–4 in)", date: "2026-09-26", time: "17:00", budget: 180, quote: 180, status: "completed", createdAt: "2026-09-15T18:00:00Z" },
  { artistId: "mei-lin", service: "small", serviceName: "Small piece", idea: "A mandala centered on the elbow so it moves cleanly.", placement: "Forearm", size: "Medium (4–7 in)", date: "2026-10-24", time: "11:00", budget: 400, quote: 400, status: "completed", createdAt: "2026-10-08T12:00:00Z" },
  { artistId: "viktor-lind", service: "custom", serviceName: "Custom session", idea: "A blackout band over a tattoo I got last month.", placement: "Forearm", size: "Medium (4–7 in)", date: "2026-11-14", time: "14:00", budget: 500, quote: null, status: "declined", createdAt: "2026-10-26T15:00:00Z", note: "The tattoo underneath needs to fully heal before I can black it out." },
  { artistId: "diego-ramos", service: "small", serviceName: "Small piece", idea: "One word in hand-drawn script on the side of my hand.", placement: "Hand", size: "Tiny (under 2 in)", date: "2026-12-01", time: "15:30", budget: 170, quote: null, status: "cancelled", createdAt: "2026-11-01T12:00:00Z", note: "Cancelled by the customer before the artist responded." },
  { artistId: "rosie-gallagher", service: "small", serviceName: "Small piece", idea: "A pair of cherries from the flash sheet, on the ankle.", placement: "Ankle", size: "Small (2–4 in)", date: "2026-11-28", time: "12:30", budget: 180, quote: null, status: "cancelled", createdAt: "2026-11-05T10:00:00Z", note: "Cancelled by the customer before the artist responded." },
];

function later(at: string, days: number) {
  return new Date(Date.parse(at) + days * 86400000).toISOString().replace(".000Z", "Z");
}

function mayaRequestId(request: MayaRequest) {
  return `bk-maya-${request.artistId.split("-")[0]}`;
}

function mayaDeposit(request: MayaRequest) {
  return request.quote === null ? null : Math.round(request.quote * 0.3);
}

function mayaRequestBooking(request: MayaRequest): Booking {
  const accepted = later(request.createdAt, 1);
  const deposited = later(request.createdAt, 2);
  const finished = `${request.date}T21:00:00Z`;
  const submitted = event(request.createdAt, "pending", "Request submitted.", "customer");
  const history =
    request.status === "pending"
      ? [submitted]
      : request.status === "cancelled"
        ? [submitted, event(accepted, "cancelled", request.note ?? "Cancelled by the customer.", "customer")]
        : request.status === "declined"
          ? [submitted, event(accepted, "declined", request.note ?? "Declined by the artist.", "artist")]
          : [
              submitted,
              event(accepted, "awaiting_deposit", "Accepted at the requested time.", "artist"),
              event(deposited, "confirmed", "Deposit recorded.", "customer"),
              ...(request.status === "completed" ? [event(finished, "completed" as const, "Marked complete.", "artist" as const)] : []),
            ];
  return {
    id: mayaRequestId(request),
    customerId: "maya-chen",
    artistId: request.artistId,
    serviceId: request.service ? `svc-${request.artistId}-${request.service}` : null,
    serviceName: request.serviceName,
    idea: request.idea,
    placement: request.placement,
    size: request.size,
    references: [],
    requestedDate: request.date,
    requestedTime: request.time,
    appointmentDate: request.date,
    appointmentTime: request.time,
    proposedDate: null,
    proposedTime: null,
    quote: request.quote,
    deposit: mayaDeposit(request),
    customerBudget: request.budget,
    artistNote: request.status === "declined" ? request.note ?? "" : request.quote === null ? "" : "Accepted at the requested time.",
    status: request.status,
    createdAt: request.createdAt,
    updatedAt: history[history.length - 1].at,
    history,
  };
}

function mayaRequestPayments(request: MayaRequest): Transaction[] {
  const deposit = mayaDeposit(request);
  if (request.quote === null || deposit === null || (request.status !== "confirmed" && request.status !== "completed")) return [];
  const id = mayaRequestId(request);
  const rows = [paid(id, "maya-chen", request.artistId, request.quote, deposit, later(request.createdAt, 2), "Deposit paid at checkout.")];
  if (request.status === "completed") rows.push(settled(id, "maya-chen", request.artistId, request.quote, deposit, `${request.date}T21:00:00Z`));
  return rows;
}

function buildBookings(): Booking[] {
  return [
    makeBooking({
      id: "bk-maya-nova",
      customerId: "maya-chen",
      artistId: "nova-reyes",
      serviceId: "svc-nova-reyes-small",
      serviceName: "Small piece",
      idea: "A four-inch olive branch on the inner forearm. Fine line only, no shading, stem following the arm.",
      placement: "Forearm",
      size: "Small (2–4 in)",
      references: [{ id: "ref-maya-nova", name: "Olive study", url: workAt(0, 900) }],
      requestedDate: "2026-11-18",
      requestedTime: "14:00",
      appointmentDate: "2026-11-18",
      appointmentTime: "14:00",
      proposedDate: null,
      proposedTime: null,
      quote: 420,
      deposit: 126,
      customerBudget: 420,
      artistNote: "Accepted at the requested time.",
      status: "confirmed",
      createdAt: "2026-11-01T15:00:00Z",
      updatedAt: "2026-11-02T18:10:00Z",
      history: [
        event("2026-11-01T15:00:00Z", "pending", "Request submitted.", "customer"),
        event("2026-11-01T19:20:00Z", "awaiting_deposit", "Accepted at the requested time.", "artist"),
        event("2026-11-02T18:10:00Z", "confirmed", "Deposit recorded.", "customer"),
      ],
    }),
    makeBooking({
      id: "bk-maya-julian",
      customerId: "maya-chen",
      artistId: "julian-cho",
      serviceId: null,
      serviceName: "Custom Japanese session",
      idea: "A quieter Hokusai-inspired wave on the calf. I want the line to read, but not a full background yet.",
      placement: "Calf",
      size: "Large (7–12 in)",
      references: [{ id: "ref-maya-julian", name: "Wave reference", url: workAt(2, 900) }],
      requestedDate: "2026-11-24",
      requestedTime: "12:30",
      appointmentDate: "2026-11-24",
      appointmentTime: "12:30",
      proposedDate: null,
      proposedTime: null,
      quote: null,
      deposit: null,
      customerBudget: 900,
      artistNote: "",
      status: "pending",
      createdAt: "2026-11-08T16:40:00Z",
      updatedAt: "2026-11-08T16:40:00Z",
      history: [event("2026-11-08T16:40:00Z", "pending", "Request submitted.", "customer")],
    }),
    makeBooking({
      id: "bk-maya-amara",
      customerId: "maya-chen",
      artistId: "amara-blake",
      serviceId: "svc-amara-blake-custom",
      serviceName: "Custom session",
      idea: "Black and gray portrait of my grandmother from a 1978 photograph. Upper arm, large enough to read her expression.",
      placement: "Upper arm",
      size: "Large (7–12 in)",
      references: [{ id: "ref-maya-amara", name: "1978 photograph", url: workAt(4, 900) }],
      requestedDate: "2026-12-02",
      requestedTime: "11:00",
      appointmentDate: "2026-12-02",
      appointmentTime: "11:00",
      proposedDate: null,
      proposedTime: null,
      quote: 1400,
      deposit: 420,
      customerBudget: 1400,
      artistNote: "Two sessions. Deposit holds the first.",
      status: "awaiting_deposit",
      createdAt: "2026-11-05T14:00:00Z",
      updatedAt: "2026-11-06T17:00:00Z",
      history: [
        event("2026-11-05T14:00:00Z", "pending", "Request submitted.", "customer"),
        event("2026-11-06T17:00:00Z", "awaiting_deposit", "Accepted at the requested time.", "artist"),
      ],
    }),
    makeBooking({
      id: "bk-maya-sage",
      customerId: "maya-chen",
      artistId: "sage-okonkwo",
      serviceId: "svc-sage-okonkwo-small",
      serviceName: "Small piece",
      idea: "A narrow geometric band just above the ankle.",
      placement: "Ankle",
      size: "Small (2–4 in)",
      references: [],
      requestedDate: "2026-10-02",
      requestedTime: "14:00",
      appointmentDate: "2026-10-02",
      appointmentTime: "14:00",
      proposedDate: null,
      proposedTime: null,
      quote: 480,
      deposit: 144,
      customerBudget: 480,
      artistNote: "Completed in one sitting.",
      status: "completed",
      createdAt: "2026-09-20T15:00:00Z",
      updatedAt: "2026-10-02T21:00:00Z",
      history: [
        event("2026-09-20T15:00:00Z", "pending", "Request submitted.", "customer"),
        event("2026-09-21T12:00:00Z", "awaiting_deposit", "Accepted at the requested time.", "artist"),
        event("2026-09-21T18:00:00Z", "confirmed", "Deposit recorded.", "customer"),
        event("2026-10-02T21:00:00Z", "completed", "Marked complete.", "artist"),
      ],
    }),
    makeBooking({
      id: "bk-maya-river",
      customerId: "maya-chen",
      artistId: "river-alvarez",
      serviceId: null,
      serviceName: "Custom black and gray",
      idea: "A moth on the shoulder. I cancelled after deciding the placement was wrong.",
      placement: "Shoulder",
      size: "Medium (4–7 in)",
      references: [],
      requestedDate: "2026-11-30",
      requestedTime: "15:30",
      appointmentDate: "2026-11-30",
      appointmentTime: "15:30",
      proposedDate: null,
      proposedTime: null,
      quote: null,
      deposit: null,
      customerBudget: 600,
      artistNote: "",
      status: "cancelled",
      createdAt: "2026-11-03T13:00:00Z",
      updatedAt: "2026-11-04T11:00:00Z",
      history: [
        event("2026-11-03T13:00:00Z", "pending", "Request submitted.", "customer"),
        event("2026-11-04T11:00:00Z", "cancelled", "Cancelled by the customer before the artist responded.", "customer"),
      ],
    }),
    makeBooking({
      id: "bk-maya-cass",
      customerId: "maya-chen",
      artistId: "cass-nguyen",
      serviceId: "svc-cass-nguyen-small",
      serviceName: "Small piece",
      idea: "An illustrative snake wrapping the forearm, black only, about six inches.",
      placement: "Forearm",
      size: "Medium (4–7 in)",
      references: [{ id: "ref-maya-cass", name: "Snake study", url: workAt(6, 900) }],
      requestedDate: "2026-11-21",
      requestedTime: "15:30",
      appointmentDate: "2026-11-21",
      appointmentTime: "15:30",
      proposedDate: "2026-11-28",
      proposedTime: "14:00",
      quote: 540,
      deposit: 162,
      customerBudget: 400,
      artistNote: "The 21st is too tight for this scale. I can do the 28th and the price needs to come up.",
      status: "artist_proposed_changes",
      createdAt: "2026-11-07T18:00:00Z",
      updatedAt: "2026-11-09T16:00:00Z",
      history: [
        event("2026-11-07T18:00:00Z", "pending", "Request submitted.", "customer"),
        event("2026-11-09T16:00:00Z", "artist_proposed_changes", "The 21st is too tight for this scale. I can do the 28th and the price needs to come up.", "artist"),
      ],
    }),
    makeBooking({
      id: "bk-jordan-nova",
      customerId: "jordan-ellis",
      artistId: "nova-reyes",
      serviceId: "svc-nova-reyes-small",
      serviceName: "Small piece",
      idea: "Short collarbone script. Nothing cursive that will blur. I can come in for a drawing first.",
      placement: "Collarbone",
      size: "Small (2–4 in)",
      references: [],
      requestedDate: "2026-11-20",
      requestedTime: "15:30",
      appointmentDate: "2026-11-20",
      appointmentTime: "15:30",
      proposedDate: null,
      proposedTime: null,
      quote: null,
      deposit: null,
      customerBudget: 350,
      artistNote: "",
      status: "pending",
      createdAt: "2026-11-10T14:20:00Z",
      updatedAt: "2026-11-10T14:20:00Z",
      history: [event("2026-11-10T14:20:00Z", "pending", "Request submitted.", "customer")],
    }),
    makeBooking({
      id: "bk-samira-nova",
      customerId: "samira-patel",
      artistId: "nova-reyes",
      serviceId: "svc-nova-reyes-small",
      serviceName: "Small piece",
      idea: "A repeating leaf anklet that stops before the shoe line. I walk most of the day.",
      placement: "Ankle",
      size: "Small (2–4 in)",
      references: [],
      requestedDate: "2026-11-19",
      requestedTime: "11:00",
      appointmentDate: "2026-11-19",
      appointmentTime: "11:00",
      proposedDate: "2026-11-25",
      proposedTime: "13:00",
      quote: 560,
      deposit: 168,
      customerBudget: 500,
      artistNote: "Moved off the 19th so the anklet is not rushed. Price covers both ankles if you want them matched.",
      status: "artist_proposed_changes",
      createdAt: "2026-11-06T12:00:00Z",
      updatedAt: "2026-11-08T15:30:00Z",
      history: [
        event("2026-11-06T12:00:00Z", "pending", "Request submitted.", "customer"),
        event("2026-11-08T15:30:00Z", "artist_proposed_changes", "Moved off the 19th so the anklet is not rushed.", "artist"),
      ],
    }),
    makeBooking({
      id: "bk-owen-nova",
      customerId: "owen-brooks",
      artistId: "nova-reyes",
      serviceId: "svc-nova-reyes-custom",
      serviceName: "Custom session",
      idea: "A solid blackwork band around the forearm, with a hairline gap so it can be extended next year.",
      placement: "Forearm",
      size: "Medium (4–7 in)",
      references: [],
      requestedDate: "2026-11-27",
      requestedTime: "16:00",
      appointmentDate: "2026-11-27",
      appointmentTime: "16:00",
      proposedDate: null,
      proposedTime: null,
      quote: 640,
      deposit: 192,
      customerBudget: 640,
      artistNote: "Accepted. We will stencil the full circumference first.",
      status: "confirmed",
      createdAt: "2026-11-03T17:00:00Z",
      updatedAt: "2026-11-04T20:00:00Z",
      history: [
        event("2026-11-03T17:00:00Z", "pending", "Request submitted.", "customer"),
        event("2026-11-04T13:00:00Z", "awaiting_deposit", "Accepted at the requested time.", "artist"),
        event("2026-11-04T20:00:00Z", "confirmed", "Deposit recorded.", "customer"),
      ],
    }),
    makeBooking({
      id: "bk-lila-nova",
      customerId: "lila-nguyen",
      artistId: "nova-reyes",
      serviceId: "svc-nova-reyes-small",
      serviceName: "Small piece",
      idea: "A fine line fern on the ribs.",
      placement: "Ribs",
      size: "Small (2–4 in)",
      references: [],
      requestedDate: "2026-09-14",
      requestedTime: "12:30",
      appointmentDate: "2026-09-14",
      appointmentTime: "12:30",
      proposedDate: null,
      proposedTime: null,
      quote: 300,
      deposit: 90,
      customerBudget: 300,
      artistNote: "Healed cleanly.",
      status: "completed",
      createdAt: "2026-09-01T15:00:00Z",
      updatedAt: "2026-09-14T20:00:00Z",
      history: [
        event("2026-09-01T15:00:00Z", "pending", "Request submitted.", "customer"),
        event("2026-09-02T12:00:00Z", "awaiting_deposit", "Accepted at the requested time.", "artist"),
        event("2026-09-02T19:00:00Z", "confirmed", "Deposit recorded.", "customer"),
        event("2026-09-14T20:00:00Z", "completed", "Marked complete.", "artist"),
      ],
    }),
    makeBooking({
      id: "bk-chris-nova",
      customerId: "chris-delgado",
      artistId: "nova-reyes",
      serviceId: "svc-nova-reyes-custom",
      serviceName: "Custom session",
      idea: "A small portrait of my dog. The photo is sharp. I budgeted less than the quote that came back.",
      placement: "Thigh",
      size: "Medium (4–7 in)",
      references: [{ id: "ref-chris-nova", name: "Dog photo", url: workAt(8, 900) }],
      requestedDate: "2026-12-05",
      requestedTime: "14:00",
      appointmentDate: "2026-12-05",
      appointmentTime: "14:00",
      proposedDate: null,
      proposedTime: null,
      quote: 720,
      deposit: 216,
      customerBudget: 500,
      artistNote: "Same date. The portrait cannot be done well at the original budget.",
      status: "awaiting_customer_confirmation",
      createdAt: "2026-11-04T16:00:00Z",
      updatedAt: "2026-11-05T18:00:00Z",
      history: [
        event("2026-11-04T16:00:00Z", "pending", "Request submitted.", "customer"),
        event("2026-11-05T18:00:00Z", "awaiting_customer_confirmation", "Same date. The portrait cannot be done well at the original budget.", "artist"),
      ],
    }),
    makeBooking({
      id: "bk-jordan-leo",
      customerId: "jordan-ellis",
      artistId: "leo-marino",
      serviceId: "svc-leo-marino-small",
      serviceName: "Small piece",
      idea: "Traditional dagger on the calf. I am disputing the healed color.",
      placement: "Calf",
      size: "Small (2–4 in)",
      references: [],
      requestedDate: "2026-10-20",
      requestedTime: "11:00",
      appointmentDate: "2026-10-20",
      appointmentTime: "11:00",
      proposedDate: null,
      proposedTime: null,
      quote: 220,
      deposit: 66,
      customerBudget: 220,
      artistNote: "Flash dagger, one hour.",
      status: "disputed",
      createdAt: "2026-10-08T15:00:00Z",
      updatedAt: "2026-11-01T12:00:00Z",
      history: [
        event("2026-10-08T15:00:00Z", "pending", "Request submitted.", "customer"),
        event("2026-10-08T18:00:00Z", "awaiting_deposit", "Accepted at the requested time.", "artist"),
        event("2026-10-09T12:00:00Z", "confirmed", "Deposit recorded.", "customer"),
        event("2026-11-01T12:00:00Z", "disputed", "Color healed patchy and I want the deposit reviewed.", "customer"),
      ],
    }),
    makeBooking({
      id: "bk-owen-priya",
      customerId: "owen-brooks",
      artistId: "priya-shah",
      serviceId: "svc-priya-shah-small",
      serviceName: "Small piece",
      idea: "A fine line wrist lace. Refunded after the studio closed that week.",
      placement: "Wrist",
      size: "Tiny (under 2 in)",
      references: [],
      requestedDate: "2026-10-28",
      requestedTime: "12:30",
      appointmentDate: "2026-10-28",
      appointmentTime: "12:30",
      proposedDate: null,
      proposedTime: null,
      quote: 260,
      deposit: 78,
      customerBudget: 260,
      artistNote: "Studio week was cancelled.",
      status: "refunded",
      createdAt: "2026-10-10T15:00:00Z",
      updatedAt: "2026-10-18T16:00:00Z",
      history: [
        event("2026-10-10T15:00:00Z", "pending", "Request submitted.", "customer"),
        event("2026-10-11T12:00:00Z", "awaiting_deposit", "Accepted at the requested time.", "artist"),
        event("2026-10-11T18:00:00Z", "confirmed", "Deposit recorded.", "customer"),
        event("2026-10-18T16:00:00Z", "refunded", "Refunded after the studio week was cancelled.", "admin"),
      ],
    }),
    makeBooking({
      id: "bk-lila-river",
      customerId: "lila-nguyen",
      artistId: "river-alvarez",
      serviceId: null,
      serviceName: "Custom black and gray",
      idea: "A large moth over an old stick-and-poke. River declined because the old work needs laser first.",
      placement: "Shoulder",
      size: "Large (7–12 in)",
      references: [],
      requestedDate: "2026-11-16",
      requestedTime: "11:00",
      appointmentDate: "2026-11-16",
      appointmentTime: "11:00",
      proposedDate: null,
      proposedTime: null,
      quote: null,
      deposit: null,
      customerBudget: 800,
      artistNote: "The old stick-and-poke needs fading before I can cover it cleanly.",
      status: "declined",
      createdAt: "2026-10-22T15:00:00Z",
      updatedAt: "2026-10-23T14:00:00Z",
      history: [
        event("2026-10-22T15:00:00Z", "pending", "Request submitted.", "customer"),
        event("2026-10-23T14:00:00Z", "declined", "The old stick-and-poke needs fading before I can cover it cleanly.", "artist"),
      ],
    }),
    ...MORE_MAYA_REQUESTS.map(mayaRequestBooking),
  ];
}

function buildTransactions(bookings: Booking[]): Transaction[] {
  const find = (id: string) => bookings.find((booking) => booking.id === id)!;
  const rows: Transaction[] = [
    paid("bk-maya-nova", "maya-chen", "nova-reyes", 420, 126, "2026-11-02T18:10:00Z", "Deposit paid at checkout."),
    paid("bk-maya-sage", "maya-chen", "sage-okonkwo", 480, 144, "2026-09-21T18:00:00Z", "Deposit paid at checkout."),
    settled("bk-maya-sage", "maya-chen", "sage-okonkwo", 480, 144, "2026-10-02T21:00:00Z"),
    paid("bk-owen-nova", "owen-brooks", "nova-reyes", 640, 192, "2026-11-04T20:00:00Z", "Deposit paid at checkout."),
    paid("bk-lila-nova", "lila-nguyen", "nova-reyes", 300, 90, "2026-09-02T19:00:00Z", "Deposit paid at checkout."),
    settled("bk-lila-nova", "lila-nguyen", "nova-reyes", 300, 90, "2026-09-14T20:00:00Z"),
    paid("bk-jordan-leo", "jordan-ellis", "leo-marino", 220, 66, "2026-10-09T12:00:00Z", "Deposit paid at checkout."),
    paid("bk-owen-priya", "owen-brooks", "priya-shah", 260, 78, "2026-10-11T18:00:00Z", "Deposit paid at checkout."),
    ...MORE_MAYA_REQUESTS.flatMap(mayaRequestPayments),
  ];
  const priya = find("bk-owen-priya");
  const deposit = rows.find((row) => row.id === "tx-bk-owen-priya-deposit")!;
  rows.push({
    id: "tx-bk-owen-priya-refund",
    bookingId: priya.id,
    customerId: priya.customerId,
    artistId: priya.artistId,
    type: "refund",
    amount: -deposit.amount,
    commission: -deposit.commission,
    artistNet: -deposit.artistNet,
    createdAt: "2026-10-18T16:00:00Z",
    note: "Refunded after the studio week was cancelled.",
  });
  return rows;
}

function buildConversations(): Conversation[] {
  return [
    {
      id: "conv-maya-nova",
      customerId: "maya-chen",
      artistId: "nova-reyes",
      updatedAt: "2026-11-09T15:00:00Z",
      messages: [
        { id: "m1", senderRole: "customer", senderId: "maya-chen", body: "Hi Nova — inner forearm, about four inches, fine line olive branch. I attached the study.", createdAt: "2026-11-01T15:05:00Z", attachment: { name: "Olive study", url: workAt(0, 800) } },
        { id: "m2", senderRole: "artist", senderId: "nova-reyes", body: "This scale works. I can draw the stem so it follows the arm. November 18 at 2pm is open once the deposit is in.", createdAt: "2026-11-01T19:30:00Z" },
        { id: "m3", senderRole: "customer", senderId: "maya-chen", body: "November 18 is good. I'll pay the deposit.", createdAt: "2026-11-02T18:12:00Z" },
        { id: "m4", senderRole: "artist", senderId: "nova-reyes", body: "See you on the 18th. Come hydrated, and skip anything that thins your blood that week.", createdAt: "2026-11-09T15:00:00Z" },
      ],
    },
    {
      id: "conv-maya-julian",
      customerId: "maya-chen",
      artistId: "julian-cho",
      updatedAt: "2026-11-09T13:00:00Z",
      messages: [
        { id: "m5", senderRole: "customer", senderId: "maya-chen", body: "Would a calf wave be one session or three? I have a Hokusai reference but I want it quieter.", createdAt: "2026-11-08T16:42:00Z" },
        { id: "m6", senderRole: "artist", senderId: "julian-cho", body: "A readable wave at that size is two sessions minimum. I left the request pending so we can lock a consult before I outline anything.", createdAt: "2026-11-09T13:00:00Z" },
      ],
    },
    {
      id: "conv-maya-amara",
      customerId: "maya-chen",
      artistId: "amara-blake",
      updatedAt: "2026-11-07T18:10:00Z",
      messages: [
        { id: "m7", senderRole: "customer", senderId: "maya-chen", body: "The portrait is my grandmother in 1978. I can bring the print to Lenox.", createdAt: "2026-11-06T15:00:00Z" },
        { id: "m8", senderRole: "artist", senderId: "amara-blake", body: "The photograph has enough contrast. I quoted two sessions, and the deposit holds December 2.", createdAt: "2026-11-07T18:10:00Z" },
      ],
    },
    {
      id: "conv-maya-cass",
      customerId: "maya-chen",
      artistId: "cass-nguyen",
      updatedAt: "2026-11-10T12:00:00Z",
      messages: [
        { id: "m9", senderRole: "artist", senderId: "cass-nguyen", body: "I can't do the 21st cleanly. I proposed the 28th and a higher price for the snake.", createdAt: "2026-11-09T16:05:00Z" },
        { id: "m10", senderRole: "customer", senderId: "maya-chen", body: "Looking at the new date tonight.", createdAt: "2026-11-10T12:00:00Z" },
      ],
    },
    {
      id: "conv-jordan-nova",
      customerId: "jordan-ellis",
      artistId: "nova-reyes",
      updatedAt: "2026-11-10T14:22:00Z",
      messages: [
        { id: "m11", senderRole: "customer", senderId: "jordan-ellis", body: "Collarbone script, small, nothing too cursive. Happy to do a drawing consult first.", createdAt: "2026-11-10T14:22:00Z" },
      ],
    },
    {
      id: "conv-samira-nova",
      customerId: "samira-patel",
      artistId: "nova-reyes",
      updatedAt: "2026-11-08T15:40:00Z",
      messages: [
        { id: "m12", senderRole: "customer", senderId: "samira-patel", body: "Anklet of repeating leaves. I walk a lot, so it has to stop before my shoes.", createdAt: "2026-11-07T11:00:00Z" },
        { id: "m13", senderRole: "artist", senderId: "nova-reyes", body: "I moved you to the 25th so it is not rushed. The quote in the request covers a matched pair if you want both ankles.", createdAt: "2026-11-08T15:40:00Z" },
      ],
    },
    {
      id: "conv-owen-nova",
      customerId: "owen-brooks",
      artistId: "nova-reyes",
      updatedAt: "2026-11-04T20:10:00Z",
      messages: [
        { id: "m14", senderRole: "customer", senderId: "owen-brooks", body: "Blackwork band is confirmed on my side. I'll keep the week after clear.", createdAt: "2026-11-04T20:05:00Z" },
        { id: "m15", senderRole: "artist", senderId: "nova-reyes", body: "November 27 is held. We'll stencil the full circumference before I start.", createdAt: "2026-11-04T20:10:00Z" },
      ],
    },
  ];
}

function buildReviews(): Review[] {
  const rows: Array<[string, string, string, string | undefined, number, string, string, Review["status"], string?]> = [
    ["rev-nova-1", "nova-reyes", "maya-chen", "bk-maya-nova", 5, "Exactly the scale I asked for", "Nova drew the olive branch smaller than my first instinct and it sits correctly on the forearm. Line weight is even.", "published", "2026-11-09T12:00:00Z"],
    ["rev-nova-2", "nova-reyes", "owen-brooks", "bk-owen-nova", 5, "Direct about time and price", "The blackwork band was stenciled all the way around before she started. No surprises on the quote.", "published", "2026-11-05T12:00:00Z"],
    ["rev-nova-3", "nova-reyes", "lila-nguyen", "bk-lila-nova", 5, "Fern healed clean", "Delicate without going faint. I would book the ribs with her again.", "published", "2026-09-28T12:00:00Z"],
    ["rev-nova-4", "nova-reyes", "jordan-ellis", undefined, 4, "Useful consult", "She talked me out of a cursive collarbone piece. Still waiting on the longer session.", "published", "2026-11-10T15:00:00Z"],
    ["rev-julian-1", "julian-cho", "maya-chen", undefined, 5, "Honest about session count", "Julian would not pretend a calf wave is a one-hour tattoo. That is why I sent the request.", "published", "2026-11-09T14:00:00Z"],
    ["rev-julian-2", "julian-cho", "samira-patel", undefined, 5, "Traditional rose, done properly", "Bold, settled, no muddy shading. The Orchard Street room is quiet.", "published", "2026-08-12T12:00:00Z"],
    ["rev-amara-1", "amara-blake", "lila-nguyen", undefined, 5, "She refused a bad photo", "Amara sent me back for a sharper print and the portrait is better for it.", "published", "2026-06-02T12:00:00Z"],
    ["rev-amara-2", "amara-blake", "owen-brooks", undefined, 4, "Slow and careful", "Two sessions for a pet portrait. Healing was straightforward.", "published", "2026-04-18T12:00:00Z"],
    ["rev-sage-1", "sage-okonkwo", "maya-chen", "bk-maya-sage", 5, "Band lines up", "Measured on the ankle while I was standing. It survived a month of boots.", "published", "2026-10-20T12:00:00Z"],
    ["rev-leo-1", "leo-marino", "jordan-ellis", "bk-jordan-leo", 3, "Color healed uneven", "The dagger is bold, but the red healed patchy. I opened a dispute.", "published", "2026-11-01T12:30:00Z"],
    ["rev-leo-2", "leo-marino", "owen-brooks", undefined, 5, "What traditional should be", "Readable across the room. Harbor Flash still feels like a shop, not a lobby.", "published", "2026-05-09T12:00:00Z"],
    ["rev-priya-1", "priya-shah", "samira-patel", undefined, 5, "Anklet placement was right", "She stopped the pattern where my shoe starts. That was the whole brief.", "published", "2026-09-02T12:00:00Z"],
    ["rev-cass-1", "cass-nguyen", "lila-nguyen", undefined, 5, "Looks like a print", "The snake has real contrast. Bushwick room, no upsell.", "published", "2026-10-30T12:00:00Z"],
    ["rev-cass-2", "cass-nguyen", "jordan-ellis", undefined, 4, "Good drawing, tight schedule", "Cass was clear that the date I wanted was too soon.", "published", "2026-11-09T18:00:00Z"],
    ["rev-river-1", "river-alvarez", "owen-brooks", undefined, 5, "Cover-up advice was honest", "Told me what could be covered and what needed laser. I respected the no.", "published", "2026-07-14T12:00:00Z"],
    ["rev-river-2", "river-alvarez", "samira-patel", undefined, 4, "Soft black and gray", "Moth healed softly. Appointment ran long, and he said so up front.", "published", "2026-03-22T12:00:00Z"],
    ["rev-drew-1", "drew-hale", "chris-delgado", undefined, 2, "Missed the appointment window", "Reported separately. Keeping this flagged for review.", "flagged", "2026-10-02T12:00:00Z"],
    ["rev-tess-1", "tess-callahan", "lila-nguyen", undefined, 5, "My dog, the size of a stamp", "Tess got the ears exactly right at a tiny scale.", "published", "2026-09-12T12:00:00Z"],
    ["rev-marco-1", "marco-ruiz", "jordan-ellis", undefined, 5, "Script that reads", "Every letter was drawn for my arm. No font file.", "published", "2026-08-30T12:00:00Z"],
    ["rev-alana-1", "alana-torres", "samira-patel", undefined, 5, "Color stayed soft", "The peony healed without a hard edge, just as she said.", "published", "2026-10-04T12:00:00Z"],
    ["rev-finn-1", "finn-doyle", "owen-brooks", undefined, 4, "Fast walk-in", "Picked a panther off the wall and was out in an hour.", "published", "2026-07-21T12:00:00Z"],
    ["rev-omar-1", "omar-haddad", "maya-chen", undefined, 5, "Patient with the photo", "He asked for a better scan before starting. Worth it.", "published", "2026-06-18T12:00:00Z"],
    ["rev-viktor-1", "viktor-lind", "owen-brooks", undefined, 5, "Even black", "Three passes and the sleeve is solid with no patches.", "published", "2026-05-27T12:00:00Z"],
    ["rev-elena-1", "elena-marsh", "samira-patel", undefined, 5, "Rings sit straight", "She checked the stencil twice. The lines are perfectly even.", "published", "2026-09-19T12:00:00Z"],
    ["rev-noor-1", "noor-aziz", "lila-nguyen", undefined, 4, "Small and sharp", "The bee is tiny but you can see every wing vein.", "published", "2026-10-11T12:00:00Z"],
    ["rev-ivy-1", "ivy-sinclair", "maya-chen", undefined, 5, "Worth the ferry", "The fern on my ribs looks like a botanical print.", "published", "2026-08-08T12:00:00Z"],
    ["rev-hana-1", "hana-kim", "jordan-ellis", undefined, 5, "Planned like a real sleeve", "Hana drew the whole composition before the first session.", "published", "2026-07-02T12:00:00Z"],
    ["rev-diego-1", "diego-ramos", "owen-brooks", undefined, 4, "Great lettering", "Hand-drawn names that look like they belong together.", "published", "2026-06-25T12:00:00Z"],
    ["rev-mei-1", "mei-lin", "samira-patel", undefined, 5, "The pattern meets itself", "The mandala lines up all the way around my elbow.", "published", "2026-09-27T12:00:00Z"],
    ["rev-rosie-1", "rosie-gallagher", "lila-nguyen", undefined, 5, "Fun flash day", "Grabbed cherries off the wall. Clean, bold, quick.", "published", "2026-10-16T12:00:00Z"],
    ["rev-kofi-1", "kofi-mensah", "jordan-ellis", undefined, 5, "Portrait reads on my skin", "Kofi knew exactly how much contrast my skin needed.", "published", "2026-08-21T12:00:00Z"],
    ["rev-adrian-1", "adrian-vale", "maya-chen", undefined, 5, "Looks like an engraving", "The raven has fine cross-hatching that healed crisp.", "published", "2026-07-30T12:00:00Z"],
  ];
  return rows.map(([id, artistId, customerId, bookingId, rating, title, body, status, createdAt]) => ({
    id,
    artistId,
    customerId,
    bookingId,
    rating,
    title,
    body,
    status,
    createdAt: createdAt ?? "2026-01-01T12:00:00Z",
  }));
}

const SHOPS: TattooShop[] = [
  {
    id: "atelier-north",
    name: "Atelier North",
    slug: "atelier-north",
    email: "shop@demo.com",
    phone: "347-555-0108",
    photo: portraits.nova,
    bio: "A private Williamsburg studio for fine line, ornamental, and blackwork artists.",
    borough: "Brooklyn",
    neighborhood: "Williamsburg",
    address: "118 N 6th Street, Brooklyn, NY 11249",
    website: "ateliernorth.demo",
    status: "active",
    applicationStatus: "approved",
    joinedAt: "2024-01-10",
  },
  {
    id: "30th-avenue-studio",
    name: "30th Avenue Studio",
    slug: "30th-avenue-studio",
    email: "studio@30thavenue.demo",
    phone: "718-555-0102",
    photo: portraits.sage,
    bio: "An Astoria studio for measured geometric work and bold blackwork.",
    borough: "Queens",
    neighborhood: "Astoria",
    address: "31-18 30th Avenue, Astoria, NY 11102",
    website: "30thavenue.demo",
    status: "active",
    applicationStatus: "approved",
    joinedAt: "2024-04-18",
  },
];

function alignCalendar(artists: Artist[], bookings: Booking[]) {
  const waiting = new Set(["pending", "artist_proposed_changes", "awaiting_customer_confirmation", "awaiting_deposit"]);
  return artists.map((artist) => ({
    ...artist,
    availability: artist.availability.map((day) => {
      const holds = bookings.some(
        (booking) => booking.artistId === artist.id && holdsAppointmentSlot(booking) && booking.appointmentDate === day.date,
      );
      if (holds) return { ...day, status: "open" as const };
      const requested = bookings.some((booking) => {
        if (booking.artistId !== artist.id || !waiting.has(booking.status)) return false;
        return booking.appointmentDate === day.date || booking.proposedDate === day.date || booking.requestedDate === day.date;
      });
      if (requested && day.status === "blocked") return { ...day, status: "open" as const };
      return day;
    }),
  }));
}

function buildState(): DemoState {
  const seedBookings = buildBookings();
  const artistRecords = [...ARTISTS, ...MORE_ARTISTS].map(toArtist);
  const services = artistRecords.flatMap(servicesFor);
  const bookings = seedBookings.map((booking) => ({
    ...booking,
    durationMinutes: booking.durationMinutes ?? appointmentDurationForService(booking.serviceId, services),
  }));
  const artists = alignCalendar(artistRecords, bookings);
  const portfolio = artists.flatMap((artist, index) => [...portfolioFor(artist, index * 2), ...flashFor(artist, index * 2)]);
  const transactions = buildTransactions(bookings);
  const base: DemoState = {
    artists,
    shops: SHOPS,
    hireRequests: [],
    customers: CUSTOMERS,
    styles: buildStyles(),
    categories: buildCategories(),
    services,
    portfolio,
    designOwnershipRequests: [],
    bookings,
    conversations: buildConversations(),
    posts: CUSTOMER_POSTS,
    reviews: buildReviews(),
    transactions,
    notifications: [
      { id: "nt-maya-1", userId: "maya-chen", role: "customer", title: "Deposit due", body: "Amara Blake is holding your requested time on December 2. Pay the deposit to confirm.", href: "/customer/bookings/detail?id=bk-maya-amara", read: false, createdAt: "2026-11-06T17:05:00Z", kind: "payment" },
      { id: "nt-maya-2", userId: "maya-chen", role: "customer", title: "Cass proposed a new date", body: "November 28 at 2:00 PM, with a revised price for the snake.", href: "/customer/bookings/detail?id=bk-maya-cass", read: false, createdAt: "2026-11-09T16:05:00Z", kind: "booking" },
      { id: "nt-maya-3", userId: "maya-chen", role: "customer", title: "Appointment reminder", body: "Olive branch with Nova Reyes is on November 18 at 2:00 PM.", href: "/customer/bookings/detail?id=bk-maya-nova", read: false, createdAt: "2026-11-10T09:00:00Z", kind: "reminder" },
      { id: "nt-maya-4", userId: "maya-chen", role: "customer", title: "New message from Julian Cho", body: "A readable wave is two sessions minimum.", href: "/customer/messages?thread=conv-maya-julian", read: true, createdAt: "2026-11-09T13:00:00Z", kind: "message" },
      { id: "nt-maya-5", userId: "maya-chen", role: "customer", title: "Deposit confirmed", body: "Your November 18 appointment with Nova is confirmed.", href: "/customer/bookings/detail?id=bk-maya-nova", read: true, createdAt: "2026-11-02T18:10:00Z", kind: "payment" },
      { id: "nt-nova-1", userId: "nova-reyes", role: "artist", title: "New request from Jordan Ellis", body: "Collarbone script, November 20 at 3:30 PM.", href: "/artist/bookings/detail?id=bk-jordan-nova", read: false, createdAt: "2026-11-10T14:20:00Z", kind: "booking" },
      { id: "nt-nova-2", userId: "nova-reyes", role: "artist", title: "Message from Samira Patel", body: "She confirmed the anklet has to stop before the shoe line.", href: "/artist/messages?thread=conv-samira-nova", read: false, createdAt: "2026-11-07T11:00:00Z", kind: "message" },
      { id: "nt-nova-3", userId: "nova-reyes", role: "artist", title: "Deposit received", body: "Owen Brooks confirmed the blackwork band.", href: "/artist/bookings/detail?id=bk-owen-nova", read: true, createdAt: "2026-11-04T20:00:00Z", kind: "payment" },
      { id: "nt-nova-4", userId: "nova-reyes", role: "artist", title: "Reminder", body: "Maya Chen is booked November 18 at 2:00 PM.", href: "/artist/bookings/detail?id=bk-maya-nova", read: false, createdAt: "2026-11-10T09:00:00Z", kind: "reminder" },
      { id: "nt-admin-1", userId: "avery-quinn", role: "admin", title: "Dispute opened", body: "Jordan Ellis disputed the dagger with Leo Marino.", href: "/admin/bookings/detail?id=bk-jordan-leo", read: false, createdAt: "2026-11-01T12:00:00Z", kind: "booking" },
      { id: "nt-admin-2", userId: "avery-quinn", role: "admin", title: "Artist application waiting", body: "Mina Park's Long Island City application is still pending.", href: "/admin/artists/detail?id=mina-park", read: false, createdAt: "2026-11-06T10:00:00Z", kind: "verification" },
      { id: "nt-admin-3", userId: "avery-quinn", role: "admin", title: "Report filed", body: "A review of Drew Hale was flagged for moderation.", href: "/admin/marketplace", read: true, createdAt: "2026-10-02T12:30:00Z", kind: "system" },
      { id: "nt-admin-4", userId: "avery-quinn", role: "admin", title: "Refund recorded", body: "Owen Brooks was refunded for the cancelled Mott Haven week.", href: "/admin/finance", read: true, createdAt: "2026-10-18T16:00:00Z", kind: "payment" },
    ],
    reports: [
      { id: "rpt-drew-review", type: "review", targetId: "rev-drew-1", targetLabel: "Review of Drew Hale by Chris Delgado", reporterId: "maya-chen", reason: "The review describes a missed appointment and should be checked before it stays public.", status: "open", createdAt: "2026-10-03T12:00:00Z" },
      { id: "rpt-drew-account", type: "account", targetId: "drew-hale", targetLabel: "Drew Hale", reporterId: "chris-delgado", reason: "Artist missed the booked window and did not answer messages for nine days.", status: "open", createdAt: "2026-10-04T12:00:00Z" },
      { id: "rpt-ellis-portfolio", type: "portfolio", targetId: "pf-ellis-ward-0", targetLabel: "Watercolor poppy by Ellis Ward", reporterId: "samira-patel", reason: "This image looks like it belongs to another studio's flash sheet.", status: "reviewed", createdAt: "2026-10-14T12:00:00Z" },
    ],
    activity: [
      { id: "act-1", userId: "maya-chen", role: "customer", text: "Confirmed the olive branch with Nova Reyes.", createdAt: "2026-11-02T18:10:00Z" },
      { id: "act-2", userId: "maya-chen", role: "customer", text: "Received a new date from Cass Nguyen.", createdAt: "2026-11-09T16:05:00Z" },
      { id: "act-3", userId: "maya-chen", role: "customer", text: "Sent a Japanese session request to Julian Cho.", createdAt: "2026-11-08T16:40:00Z" },
      { id: "act-4", userId: "nova-reyes", role: "artist", text: "Jordan Ellis requested a collarbone piece.", createdAt: "2026-11-10T14:20:00Z" },
      { id: "act-5", userId: "nova-reyes", role: "artist", text: "Deposit confirmed for Owen Brooks.", createdAt: "2026-11-04T20:00:00Z" },
      { id: "act-6", userId: "nova-reyes", role: "artist", text: "Proposed a new anklet date for Samira Patel.", createdAt: "2026-11-08T15:30:00Z" },
      { id: "act-7", userId: "avery-quinn", role: "admin", text: "Mina Park submitted a Long Island City application.", createdAt: "2026-11-06T10:00:00Z" },
      { id: "act-8", userId: "avery-quinn", role: "admin", text: "Recorded a refund for Owen Brooks.", createdAt: "2026-10-18T16:00:00Z" },
    ],
    settings: {
      commissionPercent: COMMISSION,
      bookingPolicy: "Artists respond to requests by accepting, declining, or proposing a new time and price. The appointment time is reserved only after the deposit is confirmed.",
      cancellationPolicy: "Each artist sets a 24- or 48-hour cancellation notice. Cancelling with that much notice refunds the deposit. A later cancellation follows the artist's rule: they may keep the deposit, keep a percentage of it, or refund it in full.",
      platformName: "BLACKLINE",
      supportEmail: "hello@blackline.demo",
      tagline: "A curated index of New York tattoo artists.",
      city: "New York",
    },
    favorites: {
      "maya-chen": [
        "nova-reyes",
        "julian-cho",
        "cass-nguyen",
        ...MORE_ARTISTS.map((artist) => artist.id),
      ],
    },
    seedVersion: SEED_VERSION,
  };
  return deriveState(base);
}

let cached: DemoState | null = null;

export function createSeed(): DemoState {
  if (!cached) cached = buildState();
  return structuredClone(cached);
}

function withMissing<T extends { id: string }>(current: T[], incoming: T[]) {
  const known = new Set(current.map((item) => item.id));
  return [...current, ...incoming.filter((item) => !known.has(item.id))];
}

export function upgradeState(stored: DemoState): DemoState {
  if (
    (stored.seedVersion ?? 1) >= SEED_VERSION &&
    Array.isArray(stored.posts) &&
    Array.isArray(stored.shops) &&
    Array.isArray(stored.hireRequests) &&
    Array.isArray(stored.designOwnershipRequests)
  ) return stored;
  const seed = createSeed();
  const known = new Set(stored.artists.map((artist) => artist.id));
  const newArtists = new Set(seed.artists.filter((artist) => !known.has(artist.id)).map((artist) => artist.id));
  const favorites = { ...stored.favorites };
  for (const [customerId, ids] of Object.entries(seed.favorites)) {
    const current = favorites[customerId] ?? [];
    const added = ids.filter((id) => newArtists.has(id) && !current.includes(id));
    if (added.length) favorites[customerId] = [...current, ...added];
  }
  const services = withMissing(stored.services, seed.services);
  const bookings = withMissing(stored.bookings, seed.bookings).map((booking) => ({
    ...booking,
    durationMinutes: booking.durationMinutes ?? appointmentDurationForService(booking.serviceId, services),
  }));
  const seededArtists = new Map(seed.artists.map((artist) => [artist.id, artist]));
  const seededCustomers = new Map(seed.customers.map((customer) => [customer.id, customer]));
  const artists = withMissing(stored.artists, seed.artists).map((artist) => ({
    ...artist,
    cancellation: artist.cancellation ?? seededArtists.get(artist.id)?.cancellation,
    socials: socialsFor(Object.values(artist.socials ?? {}).some((value) => String(value).trim())
      ? artist.socials
      : seededArtists.get(artist.id)?.socials, artist.instagram),
    availability: artist.availability.map((day) => {
      const hasHeldAppointment = bookings.some(
        (booking) => booking.artistId === artist.id && booking.appointmentDate === day.date && holdsAppointmentSlot(booking),
      );
      return day.status === "booked" && hasHeldAppointment ? { ...day, status: "open" as const } : day;
    }),
  }));
  return deriveState({
    ...stored,
    artists,
    shops: withMissing((stored as DemoState).shops ?? [], seed.shops),
    hireRequests: Array.isArray(stored.hireRequests) ? stored.hireRequests : [],
    services,
    portfolio: withMissing(stored.portfolio, seed.portfolio),
    designOwnershipRequests: Array.isArray(stored.designOwnershipRequests) ? stored.designOwnershipRequests : seed.designOwnershipRequests,
    bookings,
    posts: withMissing((stored as DemoState).posts ?? [], seed.posts).map((post) => ({
      ...post,
      likes: post.likes ?? [],
      comments: post.comments ?? [],
    })),
    customers: stored.customers.map((customer) => ({
      ...customer,
      socials: socialsFor(Object.values(customer.socials ?? {}).some((value) => String(value).trim())
        ? customer.socials
        : seededCustomers.get(customer.id)?.socials),
    })),
    reviews: withMissing(stored.reviews, seed.reviews),
    transactions: withMissing(stored.transactions, seed.transactions),
    favorites,
    seedVersion: SEED_VERSION,
  });
}

export function artistParams() {
  return createSeed().artists.map((artist) => ({ slug: artist.slug }));
}

export function styleParams() {
  return createSeed().styles.map((style) => ({ slug: style.slug }));
}
