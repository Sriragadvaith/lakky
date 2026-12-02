import { departments } from "./departments";
import type { Product, Service, StoreData } from "./model";

type SeedRow = [string, string, string, string, number, Array<[string, number]>?, string[]?];
type SeedGroup = [string, string, SeedRow[]];
const seed: SeedGroup[] = [
  ["groceries", "Grains & staples", [
    ["sona-masoori-rice", "Sona Masoori Rice", "సోనా మసూరి బియ్యం", "Kirana staples", 65, [["1 kg", 65], ["5 kg", 315]], ["biyyam", "rice"]],
    ["wheat-flour", "Wheat Flour", "గోధుమ పిండి", "Kirana staples", 55], ["sugar", "Sugar", "చక్కెర", "Kirana staples", 48],
    ["salt", "Iodised Salt", "అయోడైజ్డ్ ఉప్పు", "Tata Salt", 28]
  ]],
  ["groceries", "Pulses", [
    ["toor-dal", "Toor Dal", "కందిపప్పు", "Kirana staples", 92, [["500 g", 92], ["1 kg", 179]]],
    ["moong-dal", "Moong Dal", "పెసరపప్పు", "Kirana staples", 84], ["urad-dal", "Urad Dal", "మినపప్పు", "Kirana staples", 88],
    ["chana-dal", "Chana Dal", "శనగపప్పు", "Kirana staples", 65]
  ]],
  ["groceries", "Spices & pantry", [
    ["turmeric", "Turmeric Powder", "పసుపు పొడి", "Kirana staples", 38], ["chilli", "Chilli Powder", "కారం పొడి", "Kirana staples", 50],
    ["coriander", "Coriander Powder", "ధనియాల పొడి", "Kirana staples", 36], ["tea", "Tea Powder", "టీ పొడి", "Tata Tea", 110],
    ["coffee", "Instant Coffee", "ఇన్‌స్టంట్ కాఫీ", "BRU", 115], ["vermicelli", "Vermicelli", "సేమ్యా", "MTR", 32],
    ["maggi", "Maggi Noodles", "మ్యాగీ నూడుల్స్", "Maggi", 15]
  ]],
  ["sangam-dairy", "Sangam Dairy", [
    ["sangam-milk", "Sangam Milk", "సంగం పాలు", "Sangam Dairy", 30, [["500 ml", 30], ["1 L", 60]], ["paalu", "milk packet", "palu"]],
    ["sangam-curd", "Sangam Curd", "సంగం పెరుగు", "Sangam Dairy", 25, [["200 g", 25], ["500 g", 48]], ["yogurt", "dahi"]],
    ["sangam-buttermilk", "Sangam Buttermilk", "సంగం మజ్జిగ", "Sangam Dairy", 15, [["200 ml", 15]]],
    ["sangam-paneer", "Sangam Paneer", "సంగం పనీర్", "Sangam Dairy", 90, [["200 g", 90]]],
    ["sangam-butter", "Sangam Butter", "సంగం వెన్న", "Sangam Dairy", 62, [["100 g", 62]]],
    ["sangam-flavoured-milk", "Sangam Flavoured Milk", "సంగం ఫ్లేవర్డ్ మిల్క్", "Sangam Dairy", 30, [["200 ml", 30]]]
  ]],
  ["beverages", "Cold drinks", [
    ["thums-up", "Thums Up", "థమ్స్ అప్", "Thums Up", 45, [["250 ml", 20], ["1 L", 45], ["2 L", 95]], ["thumbs up", "thumsup", "cola"]],
    ["sprite", "Sprite", "స్ప్రైట్", "Sprite", 48, [["250 ml", 20], ["1 L", 48], ["2 L", 95]]],
    ["maaza", "Maaza", "మాజా", "Maaza", 55, [["250 ml", 20], ["1 L", 55], ["2 L", 105]], ["maja", "mango"]],
    ["limca", "Limca", "లిమ్కా", "Limca", 48, [["250 ml", 20], ["1 L", 48], ["2 L", 95]]],
    ["fanta", "Fanta", "ఫాంటా", "Fanta", 20, [["250 ml", 20], ["750 ml", 45]]],
    ["sting", "Sting", "స్టింగ్", "Sting", 20, [["250 ml", 20]]],
    ["appy-fizz", "Appy Fizz", "ఆపిల్ ఫిజ్", "Parlé Agro", 25, [["250 ml", 25]]],
    ["tata-water", "Tata Copper+ Water", "టాటా కాపర్ ప్లస్ నీరు", "Tata", 20, [["1 L", 20]]]
  ]],
  ["chocolates", "Chocolate & confectionery", [
    ["dairy-milk", "Dairy Milk", "డెయిరీ మిల్క్", "Cadbury", 40, [["23 g", 40], ["46 g", 75]]],
    ["five-star", "5 Star", "ఫైవ్ స్టార్", "Cadbury", 20], ["kitkat", "KitKat", "కిట్‌క్యాట్", "Nestlé", 25],
    ["munch", "Munch", "మంచ్", "Nestlé", 10], ["milkybar", "Milkybar", "మిల్కీబార్", "Nestlé", 25],
    ["perk", "Perk", "పెర్క్", "Cadbury", 10], ["snickers", "Snickers", "స్నికర్స్", "Mars", 45],
    ["kinder-joy", "Kinder Joy", "కిండర్ జాయ్", "Kinder", 50], ["gems", "Gems", "జెమ్స్", "Cadbury", 10],
    ["melody", "Melody Toffee", "మెలోడీ టాఫీ", "Parle", 20], ["alpenliebe", "Alpenliebe Candy", "ఆల్పెన్‌లీబె క్యాండీ", "Alpenliebe", 20],
    ["pulse-candy", "Pulse Candy", "పల్స్ క్యాండీ", "Pulse", 25], ["eclairs", "Eclairs Toffee", "ఎక్లేర్స్ టాఫీ", "Cadbury", 20],
    ["lollipops", "Fruit Lollipops", "పండ్ల లాలీపాప్స్", "Confectionery", 10]
  ]],
  ["snacks", "Biscuits & cookies", [
    ["dark-fantasy", "Dark Fantasy Choco Fills", "డార్క్ ఫాంటసీ చోకో ఫిల్స్", "Sunfeast", 45, [["75 g", 45]]],
    ["good-day", "Good Day Butter Cookies", "గుడ్ డే బటర్ బిస్కెట్లు", "Britannia", 30, [["100 g", 30]]],
    ["hide-and-seek", "Hide & Seek", "హైడ్ అండ్ సీక్", "Parle", 35], ["happy-happy", "Happy Happy", "హ్యాపీ హ్యాపీ", "Parle", 10],
    ["oreo", "Oreo Sandwich Cookies", "ఓరియో బిస్కెట్లు", "Oreo", 35], ["parle-g", "Parle-G", "పార్లే-జి", "Parle", 10],
    ["marie-gold", "Marie Gold", "మేరీ గోల్డ్", "Britannia", 30], ["bourbon", "Bourbon", "బోర్బన్", "Britannia", 30],
    ["milk-bikis", "Milk Bikis", "మిల్క్ బికీస్", "Britannia", 25], ["treat", "Treat Cream Biscuits", "ట్రీట్ క్రీమ్ బిస్కెట్లు", "Britannia", 25],
    ["fifty-fifty", "50-50 Biscuits", "ఫిఫ్టీ ఫిఫ్టీ బిస్కెట్లు", "Britannia", 25], ["moms-magic", "Mom's Magic", "మామ్స్ మ్యాజిక్", "Sunfeast", 30],
    ["tiger", "Tiger Biscuits", "టైగర్ బిస్కెట్లు", "Britannia", 10]
  ]],
  ["snacks", "Wafers & savouries", [
    ["waffy", "Waffy Chocolate Wafers", "వాఫీ చాక్లెట్ వేఫర్లు", "Dukes", 35],
    ["gone-mad", "Gone Mad Wafer Sticks", "గాన్ మ్యాడ్ వేఫర్ స్టిక్స్", "Gone Mad", 30],
    ["vanilla-wafer", "Vanilla Wafers", "వెనిల్లా వేఫర్లు", "Snacks", 30], ["strawberry-wafer", "Strawberry Wafers", "స్ట్రాబెర్రీ వేఫర్లు", "Snacks", 30],
    ["lays", "Lay's Potato Chips", "లేస్ బంగాళాదుంప చిప్స్", "Lay’s", 20], ["kurkure", "Kurkure", "కుర్‌కురే", "Kurkure", 20],
    ["bingo", "Bingo Chips", "బింగో చిప్స్", "Bingo!", 20], ["uncle-chipps", "Uncle Chipps", "అంకుల్ చిప్స్", "Uncle Chipps", 20],
    ["banana-chips", "Banana Chips", "అరటి చిప్స్", "Snacks", 55], ["namkeen", "Namkeen Mixture", "కారపు మిక్చర్", "Snacks", 55]
  ]],
  ["personal-care", "Bath & oral care", [
    ["lux", "Lux Bath Soap", "లక్స్ సబ్బు", "Lux", 38], ["dove-soap", "Dove Beauty Bar", "డవ్ సబ్బు", "Dove", 55],
    ["santoor", "Santoor Soap", "సంతూర్ సబ్బు", "Santoor", 38], ["lifebuoy", "Lifebuoy Soap", "లైఫ్‌బాయ్ సబ్బు", "Lifebuoy", 36],
    ["cinthol", "Cinthol Soap", "సింథాల్ సబ్బు", "Cinthol", 45], ["medimix", "Medimix Soap", "మెడిమిక్స్ సబ్బు", "Medimix", 44],
    ["pears", "Pears Soap", "పియర్స్ సబ్బు", "Pears", 52], ["dettol", "Dettol Soap", "డెటాల్ సబ్బు", "Dettol", 49],
    ["colgate", "Colgate Toothpaste", "కోల్‌గేట్ టూత్‌పేస్ట్", "Colgate", 66], ["closeup", "Closeup Toothpaste", "క్లోజప్ టూత్‌పేస్ట్", "Closeup", 65],
    ["toothbrush", "Soft Toothbrush", "మృదువైన టూత్‌బ్రష్", "Oral care", 25], ["talc", "Talcum Powder", "టాల్కం పొడి", "Personal care", 75]
  ]],
  ["personal-care", "Shampoo", [
    ["clinic-plus", "Clinic Plus Shampoo", "క్లినిక్ ప్లస్ షాంపూ", "Clinic Plus", 65, [["Sachet", 2], ["175 ml", 65]]],
    ["chik", "Chik Shampoo", "చిక్ షాంపూ", "Chik", 2], ["sunsilk", "Sunsilk Shampoo", "సన్‌సిల్క్ షాంపూ", "Sunsilk", 95],
    ["dove-shampoo", "Dove Shampoo", "డవ్ షాంపూ", "Dove", 110], ["head-and-shoulders", "Head & Shoulders", "హెడ్ అండ్ షోల్డర్స్", "Head & Shoulders", 115],
    ["pantene", "Pantene Shampoo", "పాంటీన్ షాంపూ", "Pantene", 99]
  ]],
  ["household", "Laundry & cleaning", [
    ["surf-excel", "Surf Excel Detergent", "సర్ఫ్ ఎక్సెల్ డిటర్జెంట్", "Surf Excel", 115, [["500 g", 115], ["1 kg", 210]]],
    ["ariel", "Ariel Detergent", "ఏరియల్ డిటర్జెంట్", "Ariel", 115], ["tide", "Tide Washing Powder", "టైడ్ వాషింగ్ పౌడర్", "Tide", 70],
    ["rin", "Rin Detergent Bar", "రిన్ డిటర్జెంట్ బార్", "Rin", 25], ["wheel", "Wheel Detergent", "వీల్ డిటర్జెంట్", "Wheel", 65],
    ["henko", "Henko Detergent", "హెంకో డిటర్జెంట్", "Henko", 115], ["vim", "Vim Dishwash Liquid", "విమ్ డిష్‌వాష్ లిక్విడ్", "Vim", 85],
    ["harpic", "Harpic Toilet Cleaner", "హార్పిక్ టాయిలెట్ క్లీనర్", "Harpic", 105], ["lizol", "Lizol Floor Cleaner", "లైజాల్ ఫ్లోర్ క్లీనర్", "Lizol", 115]
  ]],
  ["oils-ghee", "Cooking oils & ghee", [
    ["freedom-oil", "Freedom Sunflower Oil", "ఫ్రీడం పొద్దుతిరుగుడు నూనె", "Freedom", 145, [["1 L", 145]]],
    ["gold-winner", "Gold Winner Sunflower Oil", "గోల్డ్ విన్నర్ నూనె", "Gold Winner", 148, [["1 L", 148]]],
    ["sunpure", "Sunpure Sunflower Oil", "సన్‌ప్యూర్ నూనె", "Sunpure", 148, [["1 L", 148]]],
    ["parachute", "Parachute Coconut Oil", "పారాచూట్ కొబ్బరి నూనె", "Parachute", 88, [["200 ml", 88]]],
    ["nihar", "Nihar Coconut Oil", "నిహార్ కొబ్బరి నూనె", "Nihar", 85, [["200 ml", 85]]],
    ["sangam-ghee", "Sangam Ghee", "సంగం నెయ్యి", "Sangam Dairy", 185, [["200 ml", 185]]],
    ["amul-ghee", "Amul Ghee", "అమూల్ నెయ్యి", "Amul", 190, [["200 ml", 190]]],
    ["heritage-ghee", "Heritage Ghee", "హెరిటేజ్ నెయ్యి", "Heritage", 185, [["200 ml", 185]]]
  ]],
  ["stationery", "Paper & notebooks", [
    ["classmate-notebook", "Classmate Ruled Notebook", "క్లాస్‌మేట్ లైన్ల నోట్‌బుక్", "Classmate", 42, [["172 pages", 42], ["240 pages", 58]]],
    ["long-notebook", "Long Notebook", "పొడవాటి నోట్‌బుక్", "Stationery", 65], ["drawing-book", "Drawing Book", "డ్రాయింగ్ పుస్తకం", "Stationery", 50],
    ["record-book", "Record Book", "రికార్డ్ పుస్తకం", "Stationery", 70], ["exam-pad", "Exam Pad", "పరీక్ష అట్ట", "Stationery", 65],
    ["a4-paper", "A4 Copier Paper", "ఏ4 కాగితాలు", "JK Paper", 310, [["500 sheets", 310]]],
    ["chart-paper", "Chart Paper", "చార్ట్ పేపర్", "Stationery", 12], ["office-file", "Document File", "డాక్యుమెంట్ ఫైల్", "Stationery", 35],
    ["folder", "Document Folder", "డాక్యుమెంట్ ఫోల్డర్", "Stationery", 45], ["envelope", "Envelope", "కవర్", "Stationery", 5]
  ]],
  ["stationery", "Writing & desk supplies", [
    ["ball-pen", "Ball Point Pen", "బాల్ పాయింట్ పెన్", "Cello", 10], ["gel-pen", "Gel Pen", "జెల్ పెన్", "Reynolds", 15],
    ["pencils", "HB Pencils", "హెచ్‌బీ పెన్సిళ్లు", "Apsara", 55, [["10 pack", 55]]], ["eraser", "Eraser", "రబ్బరు", "Apsara", 5],
    ["sharpener", "Pencil Sharpener", "పెన్సిల్ షార్పనర్", "Apsara", 6], ["scale", "Ruler", "స్కేలు", "Stationery", 12],
    ["geometry-box", "Geometry Box", "జామెట్రీ బాక్స్", "Camlin", 130], ["colour-pencils", "Colour Pencils", "రంగు పెన్సిళ్లు", "Camlin", 90],
    ["sketch-pens", "Sketch Pens", "స్కెచ్ పెన్లు", "Camlin", 85], ["marker", "Permanent Marker", "పర్మనెంట్ మార్కర్", "Stationery", 25],
    ["highlighter", "Highlighter", "హైలైటర్", "Stationery", 25], ["glue-stick", "Glue Stick", "గ్లూ స్టిక్", "Stationery", 35],
    ["fevicol", "Fevicol Craft Glue", "ఫెవికాల్ జిగురు", "Fevicol", 25], ["scissors", "Scissors", "కత్తెర", "Stationery", 40],
    ["stapler", "Stapler", "స్టేప్లర్", "Kangaro", 75], ["tape", "Clear Tape", "పారదర్శక టేప్", "Stationery", 20]
  ]]
];

const featured = ["sona-masoori-rice", "sangam-milk", "thums-up", "dairy-milk", "dark-fantasy", "classmate-notebook"];
const sampleSizes: Record<string, string> = { groceries: "500 g", chocolates: "1 pack", snacks: "1 pack", stationery: "1 piece" };
const products: Product[] = seed.flatMap(([department, subcategory, products]) => products.map(
  ([id, en, te, brand, price, options, aliases], index) => ({
    id, department, subcategory, name: { en, te }, brand, aliases: aliases ?? [], active: true, featured: featured.includes(id),
    variants: (options ?? [[sampleSizes[department] ?? "1 pack", price]]).map(([size, value], variant) => ({
      sku: `${id}-${variant + 1}`.toUpperCase(), size, price: value * 100,
      stock: id === "highlighter" ? 0 : index === 5 ? 4 : 15 + index, lowStock: 5, active: true
    }))
  })
));

type ServiceRow = [string, string, string, string, string, number?];
const printing: ServiceRow[] = [
  ["xerox", "Xerox & photocopying", "జిరాక్స్ మరియు ఫోటోకాపీలు", "Black-and-white or colour copies of your original documents.", "మీ అసలు పత్రాలకు నలుపు-తెలుపు లేదా రంగు ఫోటోకాపీలు."],
  ["document-printing", "Document printing", "పత్రాల ప్రింటింగ్", "A4 and A3 printing for PDF files, images and documents.", "పీడీఎఫ్, చిత్రాలు మరియు పత్రాల కోసం ఏ4, ఏ3 ప్రింటింగ్."],
  ["colour-printing", "Colour printing", "రంగు ప్రింటింగ్", "Colour handouts, schoolwork and everyday documents.", "రంగు హ్యాండౌట్లు, పాఠశాల పనులు మరియు పత్రాలు."],
  ["poster-printing", "Poster printing & design", "పోస్టర్ ప్రింటింగ్ మరియు డిజైన్", "Print a supplied design or enquire about a custom layout.", "మీ డిజైన్‌ను ప్రింట్ చేయించండి లేదా ప్రత్యేక డిజైన్ గురించి అడగండి.", 5500],
  ["photo-printing", "Photo printing", "ఫోటో ప్రింటింగ్", "Print photographs and school or college projects.", "ఫోటోలు, పాఠశాల లేదా కళాశాల ప్రాజెక్టులను ప్రింట్ చేయించండి.", 1000],
  ["scanning", "Scanning & PDF conversion", "స్కానింగ్ మరియు పీడీఎఫ్ మార్పిడి", "Convert paper documents into a PDF.", "కాగితపు పత్రాలను పీడీఎఫ్‌గా మార్చండి.", 1000],
  ["lamination", "Lamination", "లామినేషన్", "Protect certificates, cards and other printed documents.", "ధ్రువపత్రాలు, కార్డులు మరియు ఇతర పత్రాలకు రక్షణ కల్పించండి.", 2000],
  ["id-printing", "ID card printing", "గుర్తింపు కార్డు ప్రింటింగ్", "Enquire about printing an approved ID card design.", "ఆమోదించిన గుర్తింపు కార్డు డిజైన్ ప్రింటింగ్ గురించి అడగండి.", 2000]
];
const online: ServiceRow[] = [
  ["bill-assistance", "Electricity bill assistance", "విద్యుత్ బిల్లు సహాయం", "Bring your current bill for help finding the payment details and using the provider’s official channel.", "చెల్లింపు వివరాలను తెలుసుకోవడానికి మీ విద్యుత్ బిల్లును తీసుకురండి.", 1000],
  ["water-bill", "Water bill assistance", "నీటి బిల్లు సహాయం", "Ask for help locating your water bill and provider’s official payment channel.", "నీటి బిల్లు మరియు అధికారిక చెల్లింపు మార్గం గురించి సహాయం పొందండి.", 1000],
  ["mobile-recharge", "Mobile recharge assistance", "మొబైల్ రీఛార్జ్ సహాయం", "Get help checking available recharge options in store.", "అందుబాటులో ఉన్న రీఛార్జ్ ఎంపికల గురించి దుకాణంలో సహాయం పొందండి.", 1000],
  ["dth-recharge", "DTH recharge assistance", "డీటీహెచ్ రీఛార్జ్ సహాయం", "Ask in store for help finding your provider and plan options.", "ప్రొవైడర్ మరియు ప్లాన్ ఎంపికల గురించి దుకాణంలో అడగండి.", 1000],
  ["online-applications", "Online applications", "ఆన్‌లైన్ దరఖాస్తులు", "In-store help with forms, registrations and application portals.", "ఫారాలు, రిజిస్ట్రేషన్లు మరియు దరఖాస్తు పోర్టళ్లకు దుకాణంలో సహాయం.", 2500],
  ["exam-registration", "Exam registration", "పరీక్ష రిజిస్ట్రేషన్", "Ask for assistance with exam registration portals.", "పరీక్ష రిజిస్ట్రేషన్ పోర్టళ్ల గురించి సహాయం పొందండి.", 2500],
  ["hall-tickets", "Hall tickets & results", "హాల్ టికెట్లు మరియు ఫలితాలు", "Find and print available hall tickets and exam results.", "అందుబాటులో ఉన్న హాల్ టికెట్లు, పరీక్ష ఫలితాలను చూసి ప్రింట్ చేయించండి.", 1500],
  ["internet-access", "Internet & document downloads", "ఇంటర్నెట్ మరియు పత్రాల డౌన్‌లోడ్లు", "Ask in store about browsing and downloading documents.", "బ్రౌజింగ్ మరియు పత్రాల డౌన్‌లోడ్ గురించి దుకాణంలో అడగండి.", 1500],
  ["government-forms", "Public service forms", "ప్రభుత్వ సేవల ఫారాలు", "Get help finding forms and understanding online instructions.", "ఫారాలను కనుగొనడం, ఆన్‌లైన్ సూచనలను అర్థం చేసుకోవడంలో సహాయం.", 2500]
];

function services(rows: ServiceRow[], group: Service["group"]): Service[] {
  return rows.map(([id, en, te, description, telugu, price = 0]) => ({
    id, group, name: { en, te }, description: { en: description, te: telugu }, active: true, price,
    requires: group === "printing" ? { en: "Bring your document or design when you visit.", te: "వచ్చేటప్పుడు మీ పత్రం లేదా డిజైన్ తీసుకురండి." }
      : { en: "Bring any relevant reference or paperwork to the shop.", te: "సంబంధిత రిఫరెన్సు లేదా పత్రాలను దుకాణానికి తీసుకురండి." }
  }));
}

export const demoData: StoreData = {
  demo: true, products, services: [...services(printing, "printing"), ...services(online, "online")],
  settings: {
    name: "Smart General Store", teluguName: "స్మార్ట్ జనరల్ స్టోర్", location: "India", address: "", hours: "",
    phone: "", whatsapp: "", logo: "", delivery: true, deliveryArea: "", deliveryFee: 3000, cod: true, open: true, uploads: false,
    headline: { en: "Everything You Need.|All Under One Roof.", te: "మీకు కావాల్సినవన్నీ.|ఒకే చోట." },
    subhead: {
      en: "Groceries, fresh dairy, beverages, stationery, Xerox, printing and everyday digital services — conveniently available in one place.",
      te: "కిరాణా, తాజా పాల ఉత్పత్తులు, పానీయాలు, స్టేషనరీ, జిరాక్స్, ప్రింటింగ్ మరియు రోజువారీ డిజిటల్ సేవలు ఒకే చోట."
    },
    featuredDepartments: departments.slice(0, 5).map(({ id }) => id),
    defaultLanguage: "en"
  },
  rates: { a4Mono: 200, a4Colour: 1000, a3Mono: 500, a3Colour: 2000, duplexBySheet: false }
};
