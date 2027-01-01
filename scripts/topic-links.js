/* Static, contextual navigation for the public HTML build. Labels are editorial,
   not raw suggestions: see data/keyword-map.json, the blog plan, and the
   Jan 1 search review (e.g. Delhi local SEO pricing, cleanup and build costs).
   The inventory from build-sitemap is the allowlist. No redirects or JS links. */
const fs = require('fs');
const path = require('path');

const START = '<!-- kawaki:topics -->';
const END = '<!-- /kawaki:topics -->';
const slot = '<section class="finale"';
const strip = html => html.replace(/<!-- kawaki:topics -->[\s\S]*?<!-- \/kawaki:topics -->/g, '');
const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const words = text => text.split(/\s+/);

// Short identifiers keep the lists below readable and let one destination
// carry one accurate label. They are not user input or arbitrary HTML.
const targets = {
  team: ['about', 'About the studio'],
  work: ['case-studies', 'Website and app projects'],
  services: ['services', 'Studio services'],
  cities: ['locations', 'Cities we work with'],
  plans: ['pricing', 'Website care and local SEO plans'],
  brief: ['contact', 'Discuss a project'],
  industries: ['industries', 'Industries we work with'],
  solutions: ['solutions', 'Software by industry'],
  privacy: ['privacy-policy', 'Privacy policy'],
  terms: ['terms-of-service', 'Terms of service'],
  blog: ['blog', 'Web development blog'],
  web: ['services/custom-web-development', 'Custom website development'],
  design: ['services/website-redesign', 'Website redesign services'],
  landing: ['landing-page-development', 'Landing page development'],
  cms: ['services/wordpress-development', 'WordPress development services'],
  wpdesign: ['wordpress-website-design', 'WordPress website design'],
  seoWeb: ['seo-website-development', 'SEO website development'],
  outsource: ['outsource-web-development', 'Outsource web development'],
  migration: ['website-migration', 'Website migration'],
  speed: ['services/website-performance-optimization', 'Website speed optimization'],
  apps: ['services/web-application-development', 'Web application development'],
  api: ['api-integration-services', 'API integration services'],
  mvp: ['solutions/ai-saas-mvp-development', 'AI SaaS MVP development'],
  mobile: ['services/mobile-app-development', 'Mobile app development in India'],
  care: ['website-maintenance', 'Website maintenance services'],
  conversion: ['conversion-rate-optimization', 'Conversion rate optimization'],
  store: ['ecommerce-development', 'Ecommerce development'],
  shopify: ['services/shopify-development', 'Shopify development agency'],
  woo: ['woocommerce-development', 'WooCommerce development'],
  fashion: ['solutions/fashion-ecommerce-development', 'Fashion ecommerce websites'],
  catalog: ['ecommerce-seo', 'Ecommerce SEO'],
  shopSeo: ['shopify-seo', 'Shopify SEO'],
  growth: ['ecommerce-growth-marketing', 'Ecommerce growth marketing'],
  campaign: ['email-automation', 'Email automation'],
  tech: ['technical-seo', 'Technical SEO services'],
  audit: ['technical-audit', 'Technical website audit'],
  local: ['local-seo', 'Local SEO services'],
  maps: ['google-maps-seo', 'Google Maps SEO'],
  gbp: ['google-business-profile-optimization', 'Google Business Profile optimization'],
  listings: ['local-citation-management', 'Local citations'],
  localCheck: ['local-seo-audit', 'Local SEO audit'],
  localAI: ['local-ai-search-optimization', 'Local AI search'],
  small: ['small-business-seo', 'Small business SEO'],
  search: ['services/ai-search-optimization', 'AI search optimization services'],
  overview: ['google-ai-overview-optimization', 'Google AI Overviews'],
  entity: ['entity-seo', 'Entity SEO'],
  semantic: ['semantic-seo', 'Semantic SEO'],
  gemini: ['gemini-seo', 'Gemini SEO'],
  perplexity: ['perplexity-seo', 'Perplexity SEO'],
  pr: ['digital-pr-ai-search', 'Digital PR for AI search'],
  content: ['content-strategy', 'Content strategy'],
  marketing: ['content-marketing', 'Content marketing'],
  links: ['link-building', 'Link building'],
  reddit: ['reddit-marketing', 'Reddit marketing'],
  redditSeo: ['reddit-seo', 'Reddit SEO'],
  reputation: ['reddit-reputation-management', 'Reddit reputation management'],
  saas: ['saas-seo', 'SaaS SEO'],
  saasGrowth: ['saas-growth-marketing', 'SaaS growth marketing'],
  saasWriting: ['saas-content-marketing', 'SaaS content marketing'],
  property: ['real-estate-seo', 'Real estate SEO'],
  agents: ['real-estate-ai-automation', 'Real estate AI automation'],
  propertyAds: ['real-estate-digital-marketing', 'Real estate digital marketing'],
  clinic: ['solutions/healthcare-website-development', 'Healthcare website development'],
  doctor: ['seo-for-doctors', 'SEO for doctors'],
  patients: ['solutions/hospital-management-web-portal', 'Hospital management software'],
  hospital: ['solutions/hospital-local-search-architecture', 'Hospital local search'],
  medical: ['ai-automation-for-healthcare', 'Healthcare automation'],
  healthAds: ['healthcare-digital-marketing', 'Healthcare digital marketing'],
  booking: ['appointment-booking-automation', 'Appointment booking automation'],
  erp: ['solutions/school-erp-development', 'School ERP development'],
  publish: ['solutions/high-traffic-publishing-automation', 'Publishing automation'],
  media: ['solutions/media-production-website-development', 'Media production websites'],
  hardware: ['solutions/ai-hardware-product-website', 'AI hardware product websites'],
  ai: ['services/ai-automation', 'AI automation services'],
  consult: ['ai-automation-consulting', 'AI automation consulting'],
  agent: ['ai-agent-development', 'AI agent development'],
  chat: ['ai-chatbot-development', 'AI chatbot development'],
  voice: ['ai-voice-agents', 'AI voice agents'],
  reception: ['ai-receptionist', 'AI receptionist'],
  support: ['customer-support-automation', 'Customer support automation'],
  whatsapp: ['whatsapp-automation', 'WhatsApp automation'],
  crm: ['crm-automation', 'CRM automation'],
  workflow: ['workflow-automation', 'Workflow automation'],
  n8n: ['n8n-automation', 'n8n workflows'],
  make: ['make-automation', 'Make automation'],
  zap: ['zapier-automation', 'Zapier automation'],
  leads: ['lead-generation-services', 'Lead generation services'],
  qualify: ['lead-qualification-automation', 'Lead qualification'],
  sales: ['sales-automation', 'Sales automation'],
  malware: ['services/wordpress-malware-removal', 'WordPress malware removal'],
  redirect: ['services/malicious-redirect-removal', 'Malicious redirect removal'],
  backdoor: ['services/wordpress-backdoor-removal', 'WordPress backdoor removal'],
  spam: ['services/seo-spam-removal', 'SEO spam removal'],
  blacklist: ['website-blacklist-removal', 'Website blacklist removal'],
  japanese: ['japanese-keyword-hack-removal', 'Japanese keyword hack cleanup'],
  check: ['website-security-audit', 'Website security audit'],
  wpCheck: ['services/wordpress-security-audit', 'WordPress security audit'],
  harden: ['services/website-security-hardening', 'Website security hardening'],
  firewall: ['website-firewall-setup', 'Website firewall setup'],
  recover: ['website-recovery', 'Website recovery'],
  restore: ['website-backup-restoration', 'Restore a website backup'],
  backups: ['website-backup-setup', 'Website backup setup'],
  db: ['website-database-recovery', 'Database recovery'],
  monitor: ['website-monitoring', 'Website monitoring'],
  // Reading paths and project evidence.
  cost: ['blog/how-much-does-a-custom-website-cost', 'Custom website costs'],
  quote: ['blog/how-to-evaluate-a-web-development-proposal-beyond-price', 'Compare development proposals'],
  scope: ['blog/what-to-prepare-before-hiring-web-development-agency', 'Prepare a website brief'],
  qa: ['blog/website-launch-qa-checklist-before-going-live', 'Website launch checklist'],
  rebuild: ['blog/website-redesign-checklist-keep-your-rankings', 'Redesign without losing rankings'],
  move: ['blog/website-migration-seo-checklist-canonicals-redirects', 'Migration SEO checklist'],
  partner: ['blog/white-label-web-development-agency-partnerships', 'White label partnerships'],
  vitals: ['blog/core-web-vitals-field-data-vs-lab-tests', 'Core Web Vitals explained'],
  seoGuide: ['blog/technical-seo-checklist-for-a-business-website', 'Technical SEO checklist'],
  careGuide: ['blog/what-should-website-maintenance-agreement-include', 'Maintenance agreement checklist'],
  designBrief: ['blog/delhi-interior-designer-website-project-brief', 'Interior design website brief'],
  appGuide: ['blog/web-app-development-agency-architecture-and-scoping', 'Scope a web app'],
  release: ['blog/google-play-business-app-release-checklist', 'Google Play release checklist'],
  stacks: ['blog/low-cost-saas-stack-lessons', 'SaaS technology costs'],
  shopGuide: ['blog/shopify-apps-vs-custom-integrations-how-to-choose', 'Shopify apps vs custom integrations'],
  stock: ['blog/integrating-shopify-with-erp-crm-inventory-systems', 'Shopify inventory integration'],
  catalogGuide: ['blog/ecommerce-architecture-for-growing-product-catalogs', 'Planning a product catalogue'],
  pay: ['blog/razorpay-payment-status-before-shipping', 'Razorpay payment checks'],
  b2b: ['blog/ecommerce-website-requirements-for-b2b-businesses', 'B2B ecommerce requirements'],
  aiGuide: ['blog/ai-search-optimization-services-guide', 'AI search optimization guide'],
  cite: ['blog/how-ai-search-engines-cite-sources', 'How AI cites sources'],
  policy: ['blog/ai-vendor-evaluation-checklist-small-business', 'AI vendor checklist'],
  safety: ['blog/ai-agent-reliability-evaluation', 'Test AI agent reliability'],
  first: ['blog/which-business-processes-should-you-automate-first', 'What to automate first'],
  compare: ['blog/ai-automation-vs-ai-agents', 'AI agents vs automation'],
  forms: ['blog/zoho-crm-webform-spam-protection', 'Prevent CRM form spam'],
  messages: ['blog/whatsapp-automation-for-business-what-you-can-automate', 'WhatsApp automation guide'],
  cleaning: ['blog/wordpress-malicious-redirects-cleanup', 'How to check WordPress redirects'],
  wpGuide: ['blog/wordpress-malware-removal-guide', 'WordPress cleanup guide'],
  schoolGuide: ['blog/school-erp-software-what-to-look-for', 'School ERP software checklist'],
  patientGuide: ['blog/cloud-based-hospital-management-system-guide', 'Cloud hospital systems guide'],
  delhiGuide: ['blog/how-to-choose-an-seo-company-in-delhi', 'Compare Delhi SEO agencies'],
  noidaGuide: ['blog/how-to-pick-an-seo-company-in-noida', 'Compare Noida SEO agencies'],
  kova: ['case-studies/kova', 'Kova: visual React builder'],
  decor: ['case-studies/decor-lab', 'Decor Lab: project galleries'],
  kala: ['case-studies/kala-design', 'Kala Design: portfolio website'],
  baz: ['case-studies/bazzaro', 'BAZZARO: WooCommerce store'],
  products: ['case-studies/urbanland', 'Urbanland: product catalogue'],
  slix: ['case-studies/iptv-mobile', 'Slix: Flutter streaming app'],
  spa: ['case-studies/spa-salon', 'Salon booking app'],
  next: ['case-studies/nextschool-erp', 'NextSchool: school ERP'],
  lms: ['case-studies/lms-ecosystem', 'Learning management apps'],
  nurse: ['case-studies/nursepass', 'NursePass: training portal'],
  pixza: ['case-studies/pixza', 'Pixza: AI image workspace'],
  roi: ['case-studies/fintech-roi-calculator', 'ROI calculator concept'],
};

// First matching rule wins. Order specialty subjects before their broad
// parents. Each list mixes service terms with a practical decision or example.
const collections = [
  [/^\/(?:privacy-policy|terms-of-service)$/, 'Studio policies and contact', 'privacy terms brief team plans'],
  [/^\/(?:pricing|contact|about)$/, 'Planning a project', 'plans scope cost quote services work team brief'],
  [/^\/(?:locations)$/, 'Finding a local service', 'local gbp maps localCheck web plans delhiGuide'],
  [/^\/(?:industries|solutions)$/, 'Software by industry', 'erp patients fashion mvp propertyAds solutions industries next'],
  [/^\/case-studies$/, 'Project types', 'products lms kala pixza slix baz kova'],
  [/^\/blog$/, 'Browse by subject', 'cost seoGuide wpGuide aiGuide shopGuide schoolGuide release'],
  [/^\/services$/, 'Choosing a service', 'plans quote scope cost work solutions industries'],
  [/^\/(?:directory)?$/, 'Explore the studio', 'web mobile shopify ai search local cost work'],
  [/school-erp|nextschool|lms-ecosystem/, 'School software', 'erp schoolGuide next lms mobile api apps qa'],
  [/nursepass/, 'Learning platforms', 'lms apps mobile erp api clinic next'],
  [/hospital-local|seo-for-doctors|healthcare-digital/, 'Healthcare search', 'doctor hospital gbp healthAds clinic localCheck booking maps'],
  [/healthcare|medical-|surgical-|hospital|physiotherapy|endocrinology/, 'Healthcare technology', 'clinic patients booking medical patientGuide hospital doctor api'],
  [/real-estate/, 'Real estate enquiries', 'property propertyAds agents qualify crm landing local forms'],
  [/restaurant-seo|seo-for-law-firms|local-business-marketing/, 'Local business marketing', 'local maps gbp listings localCheck landing plans'],
  [/interior-designer|decor-lab|kala-design/, 'Architecture and interiors', 'designBrief web kala decor speed local cost landing'],
  [/wedding-planner/, 'Event enquiries', 'landing web whatsapp booking crm local forms'],
  [/mobile-app|google-play|iptv-mobile/, 'Mobile apps', 'mobile release slix spa api lms qa'],
  [/appointment-booking|spa-salon|ai-receptionist/, 'Bookings and scheduling', 'booking reception spa whatsapp voice crm mobile messages'],
  [/catalog|b2b-businesses|urbanland/, 'Product catalogues', 'catalogGuide b2b products store catalog stock api baz'],
  [/payment|razorpay|upi-/, 'Ecommerce payments', 'pay api store woo monitor baz qa'],
  [/shopify.*(?:integrat|erp|inventory)/, 'Shopify integrations', 'shopGuide stock api shopify crm workflow b2b products'],
  [/shopify/, 'Shopify development', 'shopify shopSeo shopGuide stock migration catalogGuide conversion store'],
  [/ecommerce-seo|ecommerce-growth/, 'Ecommerce search', 'catalog shopSeo tech growth catalogGuide conversion baz seoGuide'],
  [/ecommerce|woocommerce|bazzaro|decoupled-commerce/, 'Ecommerce development', 'store woo shopify fashion catalogGuide baz pay products'],
  [/wordpress.*(?:malware|backdoor|redirect|security)|japanese-keyword|pharma-hack|malicious-redirect|seo-spam|blacklist/, 'WordPress cleanup', 'malware redirect backdoor wpCheck cleaning spam blacklist japanese wpGuide'],
  [/backup|database-recovery|website-recovery|malware-removal/, 'Website recovery', 'recover restore db backups malware monitor wpGuide check'],
  [/website-security|firewall|cyber-attacks|website-monitoring/, 'Website security', 'check harden firewall monitor backups wpCheck care cleaning'],
  [/wordpress/, 'WordPress development', 'cms wpdesign woo care wpCheck speed careGuide qa'],
  [/maintenance|patch|hosting/, 'Website maintenance', 'care plans careGuide backups monitor check speed restore'],
  [/website-migration|redesign/, 'Website redesign and migration', 'design rebuild migration move tech qa speed kala'],
  [/speed|performance|core-web-vitals|caching/, 'Website performance', 'speed vitals audit tech monitor web seoGuide baz'],
  [/nextjs|web-application|web-app-|kova|fintech-roi|custom-software/, 'Web applications', 'apps appGuide api kova mvp roi speed stacks'],
  [/saas-seo|saas-growth|saas-content/, 'SaaS marketing', 'saas saasWriting saasGrowth conversion tech landing content seoGuide'],
  [/saas|pixza/, 'Building a SaaS product', 'mvp apps api stacks appGuide pixza saas kova'],
  [/hardware|ai-toy/, 'AI products and safety', 'hardware safety policy agent api apps qa'],
  [/google-business-profile|google-maps|local-citation/, 'Google Business Profile', 'gbp maps listings localCheck plans local localAI'],
  [/local-ai-search/, 'Local AI search', 'localAI local gbp search entity maps cite'],
  [/local-seo|small-business-seo/, 'Local SEO', 'localCheck gbp maps listings plans small localAI local'],
  [/ai-search|ai-seo|ai-overview|perplexity|gemini|generative-engine|entity-seo|semantic-seo/, 'AI search', 'search overview entity semantic cite aiGuide gemini perplexity'],
  [/reddit/, 'Reddit and brand search', 'reddit redditSeo reputation pr content marketing links'],
  [/technical-search|technical-audit|technical-seo|search-console/, 'Technical SEO', 'tech audit seoGuide vitals move speed seoWeb search'],
  [/seo-company|seo-website-development/, 'Search visibility', 'tech local seoWeb localCheck search seoGuide maps plans'],
  [/publishing|media-production|editorial-engineering/, 'Publishing and media', 'publish media web content speed vitals decor'],
  [/marketing-agency|content-marketing|content-strategy|digital-pr|link-building|new-year-post/, 'Content and discovery', 'content marketing local pr links conversion landing leads'],
  [/whatsapp|chatbot|voice-agent|customer-support/, 'Customer support automation', 'whatsapp chat voice support messages crm reception api'],
  [/lead-|crm|sales-automation|marketing-automation|email-automation|conversion-rate/, 'Lead generation', 'leads qualify crm sales forms landing conversion roi campaign'],
  [/zapier|make-automation|n8n|workflow|api-integration/, 'Workflow automation', 'workflow n8n zap make api crm first forms'],
  [/agent|mariner|ai-vendor|claude-api|openai-api/, 'AI agents', 'agent compare safety policy chat ai api pixza'],
  [/automat|ai-website/, 'AI automation', 'ai consult first workflow agent compare crm pixza'],
  [/outsource|white-label|remote-web/, 'Development partnerships', 'outsource partner web apps quote scope qa kala'],
  [/web-design|website-design|landing-page|webflow/, 'Website design', 'web design landing wpdesign conversion cost kala scope'],
  [/web-development|website-|custom-web|agenc|web-dev/, 'Web development', 'web apps cms cost quote design seoWeb decor'],
];
const general = ['Digital projects', 'web store mobile ai search work scope'];
const localServices = {
  'web-development-company': 'Web development',
  'web-design-company': 'Website design',
  'mobile-app-development-company': 'Mobile app development',
  'local-seo-agency': 'Local SEO',
  'google-business-profile-agency': 'Google Business Profile',
  'seo-company': 'SEO services',
  'ai-automation-agency': 'AI automation',
  'ecommerce-seo-agency': 'Ecommerce SEO',
  'ai-seo-agency': 'AI search optimization',
  'digital-marketing-agency': 'Digital marketing',
  'real-estate-marketing-agency': 'Real estate marketing',
  'saas-seo-agency': 'SaaS SEO',
  'website-recovery-service': 'Website recovery',
  'remote-web-development': 'Remote web development',
  'technical-search-architecture': 'Technical search architecture'
};

function select(route, routes, cities, html) {
  const [, region, service] = route.split('/');
  const scoped = cities.has(region);
  const city = scoped ? region.charAt(0).toUpperCase() + region.slice(1) : '';
  const category = (html.match(/class="art__cat">([^<]+)/) || [])[1] || '';
  const rule = collections.find(([pattern]) => pattern.test(route)) ||
    collections.find(([pattern]) => pattern.test(category.toLowerCase().replace(/\s+/g, '-')));
  let [heading, links] = rule ? rule.slice(1) : general;
  const nearby = [];
  if (scoped) {
    if (!service) {
      heading = 'Services in ' + city;
      links = 'web local tech design apps mobile work scope';
    } else if (service === 'seo-company' || service === 'local-seo-agency') {
      if (region === 'delhi') links = 'delhiGuide ' + links;
      if (region === 'noida') links = 'noidaGuide ' + links;
    }
    for (const [slug, label] of Object.entries(localServices)) {
      const href = '/' + region + '/' + slug;
      if (href === route || !routes.has(href)) continue;
      if (service && !(/seo|google|search|marketing/.test(service)
        ? /seo-company|local-seo|google-business/.test(slug)
        : /web-design|web-development|mobile-app/.test(slug))) continue;
      nearby.push([href, label + ' in ' + city]);
    }
    if (service && routes.has('/' + region)) nearby.push(['/' + region, 'Services in ' + city]);
  }
  // Prefer new paths over repetitions of the preceding related-services list.
  const previous = html.split(slot)[0].split('<section ').at(-1);
  const candidates = words(links).map(key => {
    const [url, label] = targets[key];
    return ['/' + url, label];
  });
  const local = nearby.slice(0, service ? 1 : 4);
  if (local.length && local[0][0].endsWith('/google-business-profile-agency')) {
    const duplicate = candidates.findIndex(([href]) => href === '/google-business-profile-optimization');
    if (duplicate !== -1) candidates.splice(duplicate, 1);
  }
  const seen = new Set([route]);
  const extras = candidates.filter(([href]) => routes.has(href) && href !== route);
  const repeats = ([href]) => previous.includes('href="' + href + '"');
  const fresh = extras.filter(item => !repeats(item));
  const sorted = [...local, ...fresh, ...extras.filter(repeats)];
  const chosen = [];
  for (const pair of sorted) {
    if (seen.has(pair[0])) continue;
    seen.add(pair[0]);
    chosen.push(pair);
    if (chosen.length === 7) break;
  }
  // Leave room for a relevant project even on city pages with local shortcuts.
  const project = fresh.find(([href]) => href.startsWith('/case-studies/'));
  if (project && !seen.has(project[0])) chosen[chosen.length - 1] = project;
  if (chosen.length < 3) throw new Error('Not enough related topics for ' + route);
  return { heading, chosen };
}

function publish(publicDir, routes, citySlugs) {
  const cities = new Set(citySlugs);
  for (const route of routes) {
    if (!/^\/[a-z0-9/-]*$/.test(route)) throw new Error('Unexpected public URL: ' + route);
    const file = path.join(publicDir, (route === '/' ? 'index' : route.slice(1)) + '.html');
    const original = fs.readFileSync(file, 'utf8');
    const html = strip(original);
    if (!html.includes(slot)) throw new Error('Missing topic slot: ' + route);
    const { heading, chosen } = select(route, routes, cities, html);
    const anchors = chosen.map(([href, label]) => {
      const kind = href.startsWith('/case-studies/') ? ' class="topics__project"' : '';
      return '<a' + kind + ' href="' + escape(href) + '">' + escape(label) + '</a>';
    });
    const nav = START + '<nav class="topics wrap" aria-labelledby="topics-title">' +
      '<h2 id="topics-title">' + escape(heading) + '</h2>' +
      '<div class="topics__links">' + anchors.join('') + '</div></nav>' + END;
    const result = html.replace(slot, () => nav + slot);
    if (result !== original) fs.writeFileSync(file, result, 'utf8');
  }
  console.log('✓ [topics] Static related links added to ' + routes.size + ' canonical pages.');
}
module.exports = { strip, publish };

