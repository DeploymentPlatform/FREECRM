// Builds docs/ROADMAP-365.md from the list below and the files in /templates.
// A row is marked ✅ when templates/<id>.json exists.
// Usage: node scripts/build-roadmap.js
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

const CATEGORIES = {
  Healthcare: [
    'clinic|Clinic / doctor practice', 'dental-clinic|Dental clinic', 'eye-clinic|Eye clinic', 'physiotherapy|Physiotherapy centre',
    'diagnostic-lab|Diagnostic lab', 'pharmacy|Pharmacy / medical store', 'small-hospital|Small hospital / nursing home', 'veterinary-clinic|Veterinary clinic',
    'ayurveda-clinic|Ayurveda clinic', 'homeopathy-clinic|Homeopathy clinic', 'ivf-centre|IVF / fertility centre', 'skin-clinic|Skin & dermatology clinic',
    'hair-transplant|Hair transplant clinic', 'counselling|Psychologist / counselling practice', 'elder-care|Elder care home', 'home-nursing|Home nursing & healthcare',
    'dietitian|Dietitian / nutritionist', 'speech-therapy|Speech & occupational therapy', 'child-clinic|Child clinic (paediatrics)', 'ent-clinic|ENT clinic',
    'ortho-clinic|Orthopaedic clinic', 'blood-bank|Blood bank', 'medical-equipment|Medical equipment supplier', 'ambulance|Ambulance service',
    'telemedicine|Online doctor consultations',
  ],
  Education: [
    'coaching-institute|Coaching / tuition institute', 'school-admissions|School admissions', 'preschool|Preschool / play school', 'college-admissions|College admissions',
    'study-abroad|Study abroad consultancy', 'language-school|Language school (IELTS, spoken English)', 'music-school|Music school', 'dance-academy|Dance academy',
    'art-classes|Art & craft classes', 'driving-school|Driving school', 'computer-institute|Computer training institute', 'online-courses|Online course creator',
    'sports-academy|Sports academy', 'swimming-school|Swimming classes', 'abacus-classes|Abacus & brain development', 'coding-for-kids|Coding & robotics for kids',
    'exam-coaching|Competitive exam coaching', 'home-tuition|Home tuition network', 'placement-cell|College placement cell', 'skill-training|Skill development centre',
    'montessori|Montessori school', 'daycare|Day care / creche', 'study-centre|Library & study centre', 'mock-tests|Test series & mock test centre',
    'edtech-sales|EdTech sales team',
  ],
  Property: [
    'real-estate|Real estate agency', 'builder-sales|Builder / project sales', 'property-management|Property management & rentals', 'coworking|Co-working space',
    'pg-hostel|PG / hostel', 'construction|Construction contractor', 'architecture|Architecture firm', 'civil-consultant|Civil engineering consultant',
    'plot-sales|Plots & layout sales', 'home-loan-dsa|Home loan agent', 'property-valuation|Property valuation', 'channel-partner|Real estate channel partner',
    'building-materials|Building materials supplier', 'tiles-sanitary|Tiles & sanitary dealer', 'waterproofing|Waterproofing service', 'modular-kitchen|Modular kitchen & wardrobes',
    'surveyor|Land surveyor', 'vastu|Vastu consultant', 'facility-management|Facility management', 'society-management|Housing society / RWA',
    'warehouse-leasing|Warehouse leasing', 'commercial-leasing|Commercial leasing broker',
  ],
  'Home Services': [
    'interior-design|Interior design studio', 'plumbing|Plumbing service', 'electrician|Electrician service', 'ac-service|AC repair & service',
    'pest-control|Pest control', 'home-cleaning|Home cleaning', 'carpentry|Carpentry', 'packers-movers|Packers & movers',
    'appliance-repair|Appliance repair', 'cctv-installation|CCTV & security installation', 'water-purifier|Water purifier sales & service', 'landscaping|Landscaping & gardening',
    'home-automation|Home automation', 'laundry|Laundry & dry cleaning', 'roofing|Roofing & sheds', 'glass-aluminium|Glass & aluminium works',
    'borewell|Borewell drilling', 'lift-maintenance|Lift / elevator maintenance', 'painting-service|Home painting', 'locksmith|Locksmith',
    'pool-maintenance|Swimming pool maintenance', 'handyman|Handyman services',
  ],
  Beauty: [
    'salon-spa|Salon & spa', 'bridal-makeup|Bridal makeup artist', 'nail-studio|Nail studio', 'tattoo-studio|Tattoo studio',
    'barber-shop|Barber shop', 'beauty-academy|Beauty academy', 'cosmetics-store|Cosmetics store', 'massage-centre|Massage & spa centre',
    'mehendi-artist|Mehendi artist', 'skincare-brand|Skin care brand', 'wellness-retreat|Wellness retreat', 'hair-studio|Hair studio & extensions',
  ],
  'Fitness & Wellness': [
    'gym-fitness|Gym / fitness studio', 'yoga-studio|Yoga studio', 'martial-arts|Martial arts academy', 'personal-trainer|Personal trainer',
    'crossfit|CrossFit / functional training', 'zumba|Zumba & dance fitness', 'sports-club|Sports club', 'meditation-centre|Meditation centre',
    'weight-loss|Weight loss centre', 'pilates|Pilates studio', 'turf-booking|Turf & court booking', 'cycling-club|Cycling club',
  ],
  'Food & Hospitality': [
    'restaurant-catering|Restaurant catering & party orders', 'hotel-homestay|Hotel / homestay', 'cloud-kitchen|Cloud kitchen', 'bakery|Bakery & cake shop',
    'cafe|Cafe', 'banquet-hall|Banquet hall', 'resort|Resort', 'bar-lounge|Bar & lounge',
    'sweet-shop|Sweet shop', 'tiffin-service|Tiffin service', 'food-truck|Food truck', 'restaurant-franchise|Restaurant franchise',
    'backpacker-hostel|Backpacker hostel', 'farm-stay|Farm stay', 'ice-cream|Ice cream parlour', 'juice-bar|Juice bar',
    'organic-delivery|Organic food delivery', 'restaurant-reservations|Restaurant table reservations',
  ],
  Travel: [
    'travel-agency|Travel agency', 'tour-operator|Tour operator', 'visa-consultancy|Visa consultancy', 'taxi-service|Taxi / cab service',
    'bus-operator|Bus operator', 'car-rental|Car rental', 'bike-rental|Bike rental', 'pilgrimage-tours|Pilgrimage tours',
    'adventure-tours|Adventure & trekking', 'cruise-booking|Cruise booking', 'corporate-travel|Corporate travel desk', 'hotel-booking-agent|Hotel booking agent',
    'passport-services|Passport services', 'airport-transfer|Airport transfers', 'holiday-homes|Holiday homes',
  ],
  Events: [
    'event-management|Event management & wedding planner', 'wedding-venue|Wedding venue', 'photography-studio|Photography studio', 'videography|Videography',
    'dj-sound|DJ & sound', 'decorator|Event decorator', 'tent-house|Tent house', 'wedding-cards|Wedding card printer',
    'choreographer|Wedding choreographer', 'anchor-booking|Anchor / emcee booking', 'corporate-events|Corporate event agency', 'exhibitions|Exhibition organiser',
    'birthday-planner|Birthday party planner', 'florist|Florist', 'live-band|Live band booking', 'conference-organiser|Conference organiser',
  ],
  'Professional Services': [
    'recruitment-agency|Recruitment agency', 'law-firm|Law firm / advocate', 'ca-firm|CA / accounting firm', 'tax-consultant|Tax consultant',
    'company-registration|Company registration service', 'management-consulting|Management consultancy', 'payroll-outsourcing|HR & payroll outsourcing', 'translation-agency|Translation agency',
    'document-services|Notary & document services', 'ip-attorney|Patent & trademark attorney', 'detective-agency|Private detective agency', 'security-guards|Security guard agency',
    'business-coach|Business coach', 'life-coach|Life coach', 'career-counsellor|Career counsellor', 'audit-firm|Audit firm',
    'iso-consultant|ISO certification consultant', 'gst-filing|GST filing service', 'immigration-consultant|Immigration consultant', 'matrimony-bureau|Matrimony bureau',
    'astrologer|Astrologer', 'freelancer|Freelancer', 'virtual-assistant|Virtual assistant agency', 'staffing-agency|Temporary staffing agency',
  ],
  'Marketing & Agencies': [
    'digital-marketing-agency|Digital marketing agency', 'web-design-agency|Web design agency', 'seo-agency|SEO agency', 'social-media-agency|Social media agency',
    'pr-agency|PR agency', 'outdoor-advertising|Outdoor advertising (hoardings)', 'video-production|Video production house', 'influencer-agency|Influencer agency',
    'branding-studio|Branding & design studio', 'printing-press|Printing press', 'content-agency|Content writing agency', 'app-development|App development agency',
    'performance-marketing|Performance marketing agency', 'email-marketing|Email & WhatsApp marketing agency', 'btl-marketing|BTL / activation agency',
  ],
  'Finance & Insurance': [
    'insurance-agent|Insurance agent', 'mutual-fund-distributor|Mutual fund distributor', 'loan-agent|Loan agent / DSA', 'microfinance|Microfinance / NBFC',
    'chit-fund|Chit fund', 'gold-loan|Gold loan', 'credit-card-sales|Credit card sales team', 'sub-broker|Stock broker / sub-broker',
    'wealth-advisor|Wealth advisor', 'health-insurance|Health insurance POSP', 'motor-insurance|Motor insurance', 'credit-society|Co-operative credit society',
    'software-reseller-accounting|Accounting software reseller', 'pension-advisor|Retirement & pension advisor', 'collections-agency|Loan collections agency',
  ],
  Automotive: [
    'car-dealership|Car dealership', 'two-wheeler-dealer|Two-wheeler dealer', 'used-cars|Used car dealer', 'car-service|Car service centre',
    'tyre-shop|Tyre shop', 'car-accessories|Car accessories', 'ev-dealer|EV dealer', 'tractor-dealer|Tractor dealer',
    'commercial-vehicles|Commercial vehicle dealer', 'auto-parts|Auto spare parts', 'car-wash|Car wash & detailing', 'towing|Towing & roadside help',
    'bike-service|Bike service centre', 'driving-licence-agent|RTO & licence agent',
  ],
  'Retail & Distribution': [
    'wholesale-distributor|Wholesale distributor', 'fmcg-distributor|FMCG distributor', 'mobile-shop|Mobile phone shop', 'electronics-store|Electronics store',
    'furniture-store|Furniture store', 'jewellery-store|Jewellery store', 'textile-shop|Textile & saree shop', 'footwear-store|Footwear store',
    'optical-store|Optical store', 'kirana|Kirana / grocery store', 'supermarket|Supermarket', 'hardware-store|Hardware store',
    'stationery|Stationery & books', 'gift-shop|Gift shop', 'toy-store|Toy store', 'sports-store|Sports goods store',
    'pet-shop|Pet shop', 'home-decor|Home decor store', 'd2c-brand|D2C e-commerce brand', 'marketplace-seller|Amazon / Flipkart seller',
    'b2b-seller|B2B marketplace seller', 'medical-distributor|Medical distributor', 'agri-inputs|Seeds & fertiliser dealer', 'bicycle-shop|Bicycle shop',
    'music-store|Musical instruments store', 'perfume-store|Perfume store', 'watch-store|Watch store', 'computer-store|Computer & laptop store',
  ],
  Manufacturing: [
    'furniture-manufacturer|Furniture manufacturer', 'garment-manufacturer|Garment manufacturer', 'food-processing|Food processing unit', 'packaging-manufacturer|Packaging manufacturer',
    'plastic-products|Plastic products', 'machine-shop|Engineering / machine shop', 'chemical-manufacturer|Chemical manufacturer', 'pharma-manufacturer|Pharma manufacturer',
    'steel-fabrication|Steel fabrication', 'electrical-panels|Electrical panel maker', 'auto-components|Auto components maker', 'handicraft-exporter|Handicraft exporter',
    'rice-mill|Rice mill', 'dairy-plant|Dairy plant', 'brick-kiln|Brick kiln', 'paper-products|Paper products',
    'cosmetics-manufacturer|Cosmetics manufacturer', '3d-printing|3D printing service', 'textile-mill|Textile mill', 'contract-manufacturing|Contract manufacturing',
  ],
  Energy: [
    'solar-installation|Solar rooftop installation', 'ev-charging|EV charging stations', 'inverter-battery|Inverter & battery dealer', 'generator-service|Generator rental & service',
    'water-tanker|Water tanker supply', 'lpg-agency|LPG gas agency', 'electrical-contractor|Electrical contractor', 'biogas|Biogas plants',
    'energy-audit|Energy audit consultant', 'solar-pumps|Solar water pumps',
  ],
  Agriculture: [
    'dairy-farm|Dairy farm', 'poultry-farm|Poultry farm', 'fish-farming|Fish farming', 'plant-nursery|Plant nursery',
    'farm-equipment-rental|Farm equipment rental', 'organic-farm|Organic farm', 'fpo|Farmer producer organisation', 'cold-storage|Cold storage',
    'agri-drones|Agri drone services', 'seed-company|Seed company', 'goat-farming|Goat farming', 'mushroom-farming|Mushroom farming',
    'beekeeping|Honey & beekeeping',
  ],
  'Non-profit': [
    'ngo-donors|NGO donor management', 'volunteers|Volunteer management', 'temple-management|Temple / church / mosque management', 'alumni-association|Alumni association',
    'political-campaign|Political campaign office', 'foundation-grants|Trust & foundation grants', 'sports-league|Sports league', 'club-membership|Club membership',
    'blood-donation|Blood donation drives', 'animal-shelter|Animal shelter', 'fundraising-campaign|Fundraising campaign', 'self-help-groups|Self-help groups',
  ],
  Technology: [
    'saas-sales|SaaS startup sales', 'it-services|IT services company', 'software-reseller|Software reseller', 'cybersecurity|Cybersecurity firm',
    'networking|IT hardware & networking', 'cloud-consultant|Cloud consultant', 'broadband-isp|Broadband / ISP', 'telecom-dealer|Telecom dealer',
    'computer-repair|Computer repair', 'data-analytics|Data analytics consultancy', 'mobile-repair|Mobile repair shop', 'amc-service|AMC service company',
    'erp-partner|ERP implementation partner', 'game-studio|Game studio', 'hardware-startup|Hardware startup',
  ],
  Logistics: [
    'courier|Courier service', 'trucking|Transport / trucking', 'freight-forwarder|Freight forwarder', 'warehouse-3pl|Warehouse / 3PL',
    'last-mile|Last-mile delivery', 'customs-broker|Customs broker', 'cold-chain|Cold chain logistics', 'import-export|Import-export business',
    'shipping-agent|Shipping agent',
  ],
  'Media & Creative': [
    'youtube-creator|YouTuber / creator business', 'music-label|Music label', 'film-production|Film production', 'recording-studio|Recording studio',
    'publishing-house|Publishing house', 'newspaper-ads|Newspaper & magazine ads', 'radio-ads|Radio ad sales', 'art-gallery|Art gallery',
    'podcast|Podcast network', 'animation-studio|Animation studio',
  ],
  'Personal Services': [
    'pet-grooming|Pet grooming', 'pet-boarding|Pet boarding', 'dog-trainer|Dog trainer', 'funeral-services|Funeral services',
    'tailoring-boutique|Tailoring & boutique', 'self-storage|Self storage', 'shoe-repair|Shoe & bag repair', 'personal-shopper|Personal stylist',
    'baby-photography|Newborn & baby photography', 'elderly-companion|Senior companion service', 'maid-agency|Maid & domestic help agency', 'driver-on-call|Driver on call',
    'nanny-agency|Nanny agency',
  ],
};

const rows = [];
const seen = new Set();
for (const [cat, list] of Object.entries(CATEGORIES)) {
  for (const item of list) {
    const [id, name] = item.split('|');
    if (seen.has(id)) throw new Error(`Duplicate id: ${id}`);
    seen.add(id);
    rows.push({ cat, id, name, done: fs.existsSync(path.join(ROOT, 'templates', `${id}.json`)) });
  }
}

if (rows.length !== 365) {
  console.error(`The roadmap has ${rows.length} industries. It must have exactly 365.`);
  process.exit(1);
}

const done = rows.filter((r) => r.done).length;
let md = `# Roadmap: 365 industries

The goal: a ready-made CRM template for **365 kinds of businesses**, one for every day of the year.
Every template runs on the same engine, so each one is just a JSON file. Anyone can add one.

**Progress: ${done} / 365 done** ${'🟩'.repeat(Math.round((done / 365) * 20))}${'⬜'.repeat(20 - Math.round((done / 365) * 20))}

How to add one: read [TEMPLATES.md](TEMPLATES.md), copy a similar file from \`templates/\`, name it with the id below, run \`npm run validate-templates <id>\`, then open a pull request.
After adding a template, run \`node scripts/build-roadmap.js\` to update this page.

`;
let n = 0;
for (const cat of Object.keys(CATEGORIES)) {
  const list = rows.filter((r) => r.cat === cat);
  md += `## ${cat} (${list.filter((r) => r.done).length}/${list.length})\n\n| # | Industry | Template id | Status |\n|---|---|---|---|\n`;
  for (const r of list) {
    n += 1;
    md += `| ${n} | ${r.name} | \`${r.id}\` | ${r.done ? '✅ Done' : '⬜ Open'} |\n`;
  }
  md += '\n';
}
fs.writeFileSync(path.join(ROOT, 'docs', 'ROADMAP-365.md'), md);
console.log(`docs/ROADMAP-365.md written: ${done}/365 done`);
