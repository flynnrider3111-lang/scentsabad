import { HOUSE_NAME } from "./brand";
import type { Product, StoreSettings } from "@/db/schema";

export type Language = "en" | "ur";

export const LANG_COOKIE_NAME = "sa_lang";
export const LANG_STORAGE_KEY = "scents_abad_lang_v1";

export function isUrduText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

// Seeded English defaults so we only translate store_settings fields when the
// owner has not replaced them with custom copy.
const DEFAULT_SETTINGS_EN = {
  brandName: HOUSE_NAME,
  brandTagline: "Fine Fragrances",
  logoSubtext: "PERFUMES",
  announcementText:
    "Complimentary shipping & sample vial on orders over Rs 10,000",
  heroEyebrow: "COLLECTION 01",
  heroHeadline: "Fragrance, distilled\nto its essence.",
  heroSubheadline:
    "Small-batch eau de parfum, pure botanical oils, and home scents compounded from raw woods, mineral resins, and cold-pressed extracts.",
  heroCtaText: "Shop Collection",
  heroSecondaryCtaText: "Our Craft",
  storyEyebrow: "",
  storyHeadline: "",
  storyBody: "",
  footerNote:
    "Independent fragrance house crafting small-batch eau de parfum, pure alcohol-free perfume oils, and objects for the home.",
};

const DEFAULT_SETTINGS_UR = {
  brandName: HOUSE_NAME,
  brandTagline: "اعلیٰ معیار کی خوشبوئیں",
  logoSubtext: "پرفیومز",
  announcementText:
    "Rs 10,000 سے زائد کے آرڈر پر مفت ڈیلیوری اور اعزازی سیمپل وائل",
  heroEyebrow: "کلیکشن ۰۱",
  heroHeadline: "خوشبو کا خالص ترین\nجوہر۔",
  heroSubheadline:
    "نایاب لکڑیوں، قدرتی رال اور خالص نباتاتی عرقیات سے محدود مقدار میں تیار کردہ او ڈی پرفیوم، خالص عطر آئلز اور گھریلو خوشبوئیں۔",
  heroCtaText: "کلیکشن دیکھیں",
  heroSecondaryCtaText: "ہماری مہارت",
  storyEyebrow: "",
  storyHeadline: "",
  storyBody: "",
  footerNote:
    "ایک خودمختار خوشبو ساز ادارہ جو محدود مقدار میں او ڈی پرفیوم، الکحل سے پاک خالص پرفیوم آئلز اور گھریلو خوشبوئیں تیار کرتا ہے۔",
};

interface SeededProductTranslation {
  enTitle: string;
  enSubtitle: string;
  enDescription: string;
  title: string;
  subtitle: string;
  description: string;
  concentration: string;
  scentFamily: string;
  topNotes: string;
  heartNotes: string;
  baseNotes: string;
  longevity: string;
  sillage: string;
}

const SEEDED_PRODUCTS_UR: Record<string, SeededProductTranslation> = {
  "sel-and-cedre": {
    enTitle: "Salt & Cedar",
    enSubtitle: "Sea salt, dry Atlas cedar & white ambrette",
    enDescription:
      "Clean coastal air cut with dry timber. Salt & Cedar opens with crisp Calabrian bergamot and mineral sea salt before settling into pale Atlas cedar, papery orris, and warm skin musk. Designed for effortless daily wear in any season.",
    title: "سیل اینڈ سیڈر",
    subtitle: "سمندری نمک، خشک اٹلس دیودار اور سفید عنبریٹ",
    description:
      "ساحلی ہوا کی تازگی اور خشک دیودار کی نفیس لکڑی کا دلکش امتزاج۔ سیل اینڈ سیڈر کا آغاز کلابرین برگاموٹ اور معدنی سمندری نمک سے ہوتا ہے، جو بتدریج اٹلس دیودار، اورِس روٹ اور نرم مشک میں ڈھل جاتا ہے۔ ہر موسم میں روزمرہ استعمال کے لیے ایک باوقار انتخاب۔",
    concentration: "او ڈی پرفیوم 22%",
    scentFamily: "ووڈی منرل",
    topNotes: "سمندری نمک، کلابرین برگاموٹ، گلابی مرچ",
    heartNotes: "ساحلی لکڑی، اورِس روٹ، سفید سیج",
    baseNotes: "اٹلس دیودار، عنبریٹ سیڈ، خشک مشک",
    longevity: "8 تا 10 گھنٹے",
    sillage: "نفیس اور متوازن",
  },
  "bois-ambre": {
    enTitle: "Amber Wood",
    enSubtitle: "Warm labdanum, smoked tea & spiced amber",
    enDescription:
      "Quiet evening warmth housed in UV-protective amber glass. Crushed cardamom and dry black tea fold slowly into resinous labdanum, roasted tonka, and aged Virginia cedar. Rich without sweetness, grounded and tailored.",
    title: "بوئس عنبر",
    subtitle: "گرم لبدانم، دھوئیں دار چائے اور مسالہ دار عنبر",
    description:
      "شام کی پرسکون گرمائش، روشنی سے محفوظ عنبری شیشے کی بوتل میں بند۔ پسی ہوئی سبز الائچی اور خشک سیاہ چائے کی مہک آہستہ آہستہ لبدانم رال، بھنے ہوئے ٹونکا اور قدیم ورجینیا دیودار میں سمو جاتی ہے۔ مٹھاس کی زیادتی کے بغیر گہری اور باوقار خوشبو۔",
    concentration: "ایکسٹریٹ ڈی پرفیوم 28%",
    scentFamily: "عنبر ووڈی",
    topNotes: "سبز الائچی، ترش نارنجی، زعفران",
    heartNotes: "دھوئیں دار سیاہ چائے، سسٹس لبدانم، لوبان",
    baseNotes: "گرم عنبر رال، ورجینیا دیودار، نرم چمڑا",
    longevity: "10 تا 12 گھنٹے",
    sillage: "پُردم اور دلکش",
  },
  "vetiver-mineral": {
    enTitle: "Mineral Vetiver",
    enSubtitle: "Crushed fig leaf, damp root & green cypress",
    enDescription:
      "An architectural green composition built around earthy Haitian vetiver root. Sharp cypress needles and bruised fig leaf brighten the opening, resting over dry oakmoss, pale sandalwood, and cool river stone.",
    title: "ویٹیور منرل",
    subtitle: "انجیر کے پتے، نم جڑیں اور سرسبز صنوبر",
    description:
      "ہیٹی کے خالص خس (ویٹیور) کی جڑوں پر مبنی ایک نفیس سرسبز تخلیق۔ صنوبر کی تازگی اور انجیر کے پتوں کی چمکدار شروعات، جو شاہ بلوط کی کائی، ہلکے صندل اور ٹھنڈے دریائی پتھروں کی مہک پر ٹھہرتی ہے۔",
    concentration: "او ڈی پرفیوم 20%",
    scentFamily: "گرین ووڈی",
    topNotes: "انجیر کے پتے، پیٹی گرین، لیموں کا چھلکا",
    heartNotes: "بحیرۂ روم کا صنوبر، اینجلیکا، گلبانم",
    baseNotes: "ہیٹین خس (ویٹیور)، شاہ بلوط کی کائی، صندل",
    longevity: "8 تا 10 گھنٹے",
    sillage: "تازہ اور پُرسکون",
  },
  "pluie-de-pierre": {
    enTitle: "Stone Rain",
    enSubtitle: "Rain on slate, juniper berry & cold incense",
    enDescription:
      "Inspired by sudden rain over dark stone. Crisp juniper berry and crushed eucalyptus cool the skin immediately, giving way to dry Somalian frankincense, violet leaf, and silver birch.",
    title: "پلوئے ڈی پیئر",
    subtitle: "سنگِ سلیٹ پر بارش، جونیپر بیری اور سرد لوبان",
    description:
      "سیاہ پتھروں پر اچانک برسنے والی بارش کی مہک سے متاثر۔ جونیپر بیری اور یوکلپٹس کی ٹھنڈک جلد کو فوراً تازگی بخشتی ہے، جس کے بعد خشک صومالی لوبان، بنفشہ کے پتے اور سلور برچ کی دلکش خوشبو ابھرتی ہے۔",
    concentration: "ایکسٹریٹ ڈی پرفیوم 30%",
    scentFamily: "ایرومیٹک منرل",
    topNotes: "جونیپر بیری، برگاموٹ، بارش کی تازہ مہک",
    heartNotes: "بنفشہ کے پتے، سرد لوبان، سیاہ مرچ",
    baseNotes: "سلور برچ، سرمئی عنبر، کشمیری لکڑی",
    longevity: "10 تا 12 گھنٹے",
    sillage: "منفرد اور نمایاں",
  },
  "santal-brule-oil": {
    enTitle: "Burnished Sandalwood Oil",
    enSubtitle: "Pure alcohol-free oil · Sandalwood & myrrh",
    enDescription:
      "Concentrated botanical oil formulated without alcohol for close, slow diffusion with body heat. Creamy Mysore sandalwood, sweet myrrh tears, and faint toasted papyrus wear like a second skin alone or layered under any spray.",
    title: "صندل برولے آئل",
    subtitle: "خالص غیر الکحل عطر آئل · صندل اور مر مکی",
    description:
      "الکحل سے پاک خالص نباتاتی عطر آئل جو جسم کی حرارت کے ساتھ آہستہ آہستہ مہکتا ہے۔ میسور کا ملائم صندل، شیریں مر اور ہلکا سا پیپرس جلد کا حصہ بن جاتے ہیں — تنہا لگائیں یا کسی بھی پرفیوم اسپرے سے پہلے استعمال کریں۔",
    concentration: "خالص پرفیوم آئل",
    scentFamily: "ملائم صندل",
    topNotes: "الائچی کے دانے، ایلیمی رال",
    heartNotes: "پیپرس، شیریں مر مکی، نرم آئرس",
    baseNotes: "میسور صندل، بینزوئن، نرم مشک",
    longevity: "14 گھنٹے سے زائد",
    sillage: "قریبی اور مسحور کن",
  },
  "oud-noir-oil": {
    enTitle: "Oud Noir Oil",
    enSubtitle: "Pure alcohol-free oil · Dark agarwood & rose",
    enDescription:
      "Aged heartwood resin softened with a whisper of dry damask rose and saffron thread. Deep, composed, and remarkably smooth—one drop on the wrist carries cleanly from evening through morning.",
    title: "عودِ سیاہ آئل",
    subtitle: "خالص غیر الکحل عطر آئل · قدیم عود اور خشک گلاب",
    description:
      "قدیم عود کی گہری خوشبو جسے دمشقی خشک گلاب اور زعفران کے تاروں سے ملائم بنایا گیا ہے۔ نہایت متوازن، پُروقار اور ہموار — کلائی پر صرف ایک قطرہ شام سے صبح تک اپنی خوشبو برقرار رکھتا ہے۔",
    concentration: "خالص عطر آئل",
    scentFamily: "دھوئیں دار عود",
    topNotes: "سرخ زعفران، لونگ، جائفل",
    heartNotes: "خشک دمشقی گلاب، گوائیک لکڑی",
    baseNotes: "قدیم آسام عود، پچولی، لبدانم",
    longevity: "16 گھنٹے سے زائد",
    sillage: "گہرا اور دیرپا",
  },
  "lin-and-iris-diffuser": {
    enTitle: "Lin & Iris Diffuser",
    enSubtitle: "Home fragrance vessel · Pressed linen & white cedar",
    enDescription:
      "Understated continuous scent for living spaces and quiet studies. Crisp pressed cotton, powdery Florentine iris, and sunlit white cedar presented in a clean glass vessel with natural uncoated reeds.",
    title: "لِن اینڈ آئرس ڈیفیوزر",
    subtitle: "گھریلو خوشبو دان · تازہ لیلن اور سفید دیودار",
    description:
      "نشست گاہوں اور مطالعہ کے کمروں کے لیے مسلسل اور پرسکون مہک۔ تازہ کپاس، فلورنٹائن آئرس اور روشن سفید دیودار کی خوشبو، شفاف شیشے کی بوتل اور قدرتی بانس کی اسٹکس کے ساتھ۔",
    concentration: "نباتاتی روم آئل",
    scentFamily: "تازہ فلورل ووڈ",
    topNotes: "سفید چائے، ایلڈیہائیڈز، لیموں کے پتے",
    heartNotes: "فلورنٹائن آئرس، تازہ لیلن، میموسا",
    baseNotes: "سفید دیودار، شفاف مشک، ٹونکا",
    longevity: "4 تا 5 ماہ",
    sillage: "پورے کمرے میں متوازن مہک",
  },
  "atelier-oil-duo": {
    enTitle: "The Atelier Oil Duo",
    enSubtitle: "30 ml + 10 ml travel pairing · Santal & Oud",
    enDescription:
      "Two signature alcohol-free perfume oils paired for home and transit. Wear Burnished Sandalwood Oil through daylight hours and layer Oud Noir into the evening for a bespoke woody-resinous signature.",
    title: "دی اٹیلیئر آئل ڈوؤ",
    subtitle: "30 ملی لیٹر + 10 ملی لیٹر سفری جوڑی · صندل اور عود",
    description:
      "گھر اور سفر کے لیے ہمارے دو مقبول ترین غیر الکحل پرفیوم آئلز کا مجموعہ۔ دن کے اوقات میں صندل برولے استعمال کریں اور شام کے لیے اس پر عودِ سیاہ کی تہہ لگا کر اپنی منفرد خوشبو بنائیں۔",
    concentration: "خالص پرفیوم آئلز",
    scentFamily: "ووڈی اور رال دار",
    topNotes: "الائچی، زعفران، ایلیمی",
    heartNotes: "پیپرس، خشک گلاب، مر مکی",
    baseNotes: "صندل، قدیم عود، عنبر",
    longevity: "14 گھنٹے سے زائد",
    sillage: "تہہ در تہہ خوشبو",
  },
};

const BADGE_UR_MAP: Record<string, string> = {
  signature: "خاص پیشکش",
  bestseller: "سب سے زیادہ مقبول",
  new: "نیا",
  limited: "محدود ایڈیشن",
  set: "گفٹ سیٹ",
  "gift ready": "تحفے کے لیے موزوں",
};

const TERM_GLOSSARY_UR: [RegExp, string][] = [
  [/\bExtrait de Parfum\b/gi, "ایکسٹریٹ ڈی پرفیوم"],
  [/\bEau de Parfum\b/gi, "او ڈی پرفیوم"],
  [/\bPure Perfume Oils?\b/gi, "خالص پرفیوم آئل"],
  [/\bPure Attar Oil\b/gi, "خالص عطر آئل"],
  [/\bBotanical Room Oil\b/gi, "نباتاتی روم آئل"],
  [/\bfl oz\b/gi, "فلوئڈ اونس"],
  [/\bml\b/gi, "ملی لیٹر"],
  [/\bHours\b/gi, "گھنٹے"],
  [/\bMonths\b/gi, "ماہ"],
  [/\bSaffron\b/gi, "زعفران"],
  [/\bDamask Rose\b/gi, "دمشقی گلاب"],
  [/\bRose\b/gi, "گلاب"],
  [/\bSandalwood\b/gi, "صندل"],
  [/\bAtlas Cedar\b/gi, "اٹلس دیودار"],
  [/\bCedar\b/gi, "دیودار"],
  [/\bOud\b/gi, "عود"],
  [/\bAmber\b/gi, "عنبر"],
  [/\bMusk\b/gi, "مشک"],
  [/\bBergamot\b/gi, "برگاموٹ"],
  [/\bCardamom\b/gi, "الائچی"],
  [/\bVetiver\b/gi, "خس"],
  [/\bFrankincense\b/gi, "لوبان"],
  [/\bIncense\b/gi, "لوبان"],
  [/\bFig Leaf\b/gi, "انجیر کے پتے"],
  [/\bFig\b/gi, "انجیر"],
  [/\bSea Salt\b/gi, "سمندری نمک"],
  [/\bBlack Pepper\b/gi, "سیاہ مرچ"],
  [/\bPink Pepper\b/gi, "گلابی مرچ"],
  [/\bPatchouli\b/gi, "پچولی"],
  [/\bVanilla\b/gi, "ونیلا"],
  [/\bModerate\b/gi, "متوازن"],
  [/\bIntimate\b/gi, "نفیس اور قریبی"],
];

export function localizeGlossaryTerms(input: string, lang: Language): string {
  if (lang !== "ur" || !input || isUrduText(input)) return input;
  let out = input;
  for (const [pattern, replacement] of TERM_GLOSSARY_UR) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function localizeBadge(
  badge: string | null | undefined,
  lang: Language
): string | null {
  if (!badge) return null;
  if (lang !== "ur") return badge;
  if (isUrduText(badge)) return badge;
  return BADGE_UR_MAP[badge.trim().toLowerCase()] ?? badge;
}

export function localizeVolume(volume: string, lang: Language): string {
  if (lang !== "ur" || !volume || isUrduText(volume)) return volume;
  return localizeGlossaryTerms(volume, "ur");
}

export function localizeCategory(category: string, lang: Language): string {
  if (lang !== "ur") {
    const enMap: Record<string, string> = {
      all: "All",
      "eau-de-parfum": "Eau de Parfum",
      "attar-oils": "Perfume Oils",
      "home-incense": "Home",
      "discovery-sets": "Sets",
    };
    return enMap[category] ?? category.replace(/-/g, " ");
  }
  const urMap: Record<string, string> = {
    all: "تمام",
    "eau-de-parfum": "او ڈی پرفیوم",
    "attar-oils": "پرفیوم آئلز",
    "home-incense": "گھریلو خوشبوئیں",
    "discovery-sets": "گفٹ سیٹس",
  };
  return urMap[category] ?? category;
}

export function localizeSettings(
  settings: StoreSettings,
  lang: Language
): StoreSettings {
  if (lang !== "ur") return settings;
  return {
    ...settings,
    brandName:
      settings.brandName === DEFAULT_SETTINGS_EN.brandName
        ? DEFAULT_SETTINGS_UR.brandName
        : settings.brandName,
    brandTagline:
      settings.brandTagline === DEFAULT_SETTINGS_EN.brandTagline
        ? DEFAULT_SETTINGS_UR.brandTagline
        : settings.brandTagline,
    logoSubtext:
      settings.logoSubtext === DEFAULT_SETTINGS_EN.logoSubtext
        ? DEFAULT_SETTINGS_UR.logoSubtext
        : settings.logoSubtext,
    announcementText:
      settings.announcementText === DEFAULT_SETTINGS_EN.announcementText
        ? DEFAULT_SETTINGS_UR.announcementText
        : settings.announcementText,
    heroEyebrow:
      settings.heroEyebrow === DEFAULT_SETTINGS_EN.heroEyebrow
        ? DEFAULT_SETTINGS_UR.heroEyebrow
        : settings.heroEyebrow,
    heroHeadline:
      settings.heroHeadline === DEFAULT_SETTINGS_EN.heroHeadline
        ? DEFAULT_SETTINGS_UR.heroHeadline
        : settings.heroHeadline,
    heroSubheadline:
      settings.heroSubheadline === DEFAULT_SETTINGS_EN.heroSubheadline
        ? DEFAULT_SETTINGS_UR.heroSubheadline
        : settings.heroSubheadline,
    heroCtaText:
      settings.heroCtaText === DEFAULT_SETTINGS_EN.heroCtaText
        ? DEFAULT_SETTINGS_UR.heroCtaText
        : settings.heroCtaText,
    heroSecondaryCtaText:
      settings.heroSecondaryCtaText === DEFAULT_SETTINGS_EN.heroSecondaryCtaText
        ? DEFAULT_SETTINGS_UR.heroSecondaryCtaText
        : settings.heroSecondaryCtaText,
    storyEyebrow:
      settings.storyEyebrow === DEFAULT_SETTINGS_EN.storyEyebrow
        ? DEFAULT_SETTINGS_UR.storyEyebrow
        : settings.storyEyebrow,
    storyHeadline:
      settings.storyHeadline === DEFAULT_SETTINGS_EN.storyHeadline
        ? DEFAULT_SETTINGS_UR.storyHeadline
        : settings.storyHeadline,
    storyBody:
      settings.storyBody === DEFAULT_SETTINGS_EN.storyBody
        ? DEFAULT_SETTINGS_UR.storyBody
        : settings.storyBody,
    footerNote:
      settings.footerNote === DEFAULT_SETTINGS_EN.footerNote
        ? DEFAULT_SETTINGS_UR.footerNote
        : settings.footerNote,
  };
}

export function localizeProduct(product: Product, lang: Language): Product {
  if (lang !== "ur") return product;
  const seeded = SEEDED_PRODUCTS_UR[product.slug];
  if (!seeded) {
    return {
      ...product,
      volumeMl: localizeVolume(product.volumeMl, "ur"),
      concentration: localizeGlossaryTerms(product.concentration, "ur"),
      scentFamily: localizeGlossaryTerms(product.scentFamily, "ur"),
      topNotes: localizeGlossaryTerms(product.topNotes, "ur"),
      heartNotes: localizeGlossaryTerms(product.heartNotes, "ur"),
      baseNotes: localizeGlossaryTerms(product.baseNotes, "ur"),
      longevity: localizeGlossaryTerms(product.longevity, "ur"),
      sillage: localizeGlossaryTerms(product.sillage, "ur"),
      badge: localizeBadge(product.badge, "ur"),
    };
  }

  // Respect owner no-code edits: only substitute a seeded field if it still
  // matches the seeded English string!
  return {
    ...product,
    title: product.title === seeded.enTitle ? seeded.title : product.title,
    subtitle:
      product.subtitle === seeded.enSubtitle
        ? seeded.subtitle
        : localizeGlossaryTerms(product.subtitle, "ur"),
    description:
      product.description === seeded.enDescription
        ? seeded.description
        : product.description,
    volumeMl: localizeVolume(product.volumeMl, "ur"),
    concentration: seeded.concentration,
    scentFamily: seeded.scentFamily,
    topNotes: product.topNotes
      ? isUrduText(product.topNotes)
        ? product.topNotes
        : seeded.topNotes
      : "",
    heartNotes: product.heartNotes
      ? isUrduText(product.heartNotes)
        ? product.heartNotes
        : seeded.heartNotes
      : "",
    baseNotes: product.baseNotes
      ? isUrduText(product.baseNotes)
        ? product.baseNotes
        : seeded.baseNotes
      : "",
    longevity: localizeGlossaryTerms(seeded.longevity, "ur"),
    sillage: seeded.sillage,
    badge: localizeBadge(product.badge, "ur"),
  };
}

export function localizeProductTitleBySlug(
  slug: string,
  fallbackTitle: string,
  lang: Language
): string {
  if (lang !== "ur") return fallbackTitle;
  const seeded = SEEDED_PRODUCTS_UR[slug];
  if (seeded && fallbackTitle === seeded.enTitle) {
    return seeded.title;
  }
  return fallbackTitle;
}

const SEEDED_REVIEW_MAP_UR: Record<
  string,
  { headline: string; body: string; authorName: string }
> = {
  "Clean, dry, never sharp": {
    authorName: "نادیہ کے۔",
    headline: "صاف، نفیس اور کبھی تیز نہیں لگتی",
    body: "تازہ لیلن اور خشک دیودار جیسی پرسکون خوشبو۔ دفتر کے لیے نہایت موزوں ہے اور شام تک کپڑوں پر ہلکی مہک برقرار رہتی ہے۔",
  },
  "Quiet daily signature": {
    authorName: "دانیال آر۔",
    headline: "روزمرہ کی باوقار پہچان",
    body: "کسی قسم کی مصنوعی مٹھاس نہیں۔ سمندری نمک کا آغاز بیس منٹ میں ایک نہایت دلکش اور پرسکون لکڑی کی خوشبو میں بدل جاتا ہے۔",
  },
  "Warm smoked tea done right": {
    authorName: "ثناء ایم۔",
    headline: "دھوئیں دار چائے اور عنبر کا بہترین توازن",
    body: "اکثر عنبر پرفیومز بھاری لگتے ہیں، مگر الائچی اور خشک سیاہ چائے نے اسے شام کے لیے نہایت متوازن اور شاندار بنا دیا ہے۔",
  },
  "Remarkably smooth oil": {
    authorName: "طارق اے۔",
    headline: "نہایت ملائم اور دیرپا عطر آئل",
    body: "کلائی پر صرف دو قطرے تمام شام مہکتے رہتے ہیں۔ گہرے عود اور خشک گلاب کا امتزاج شور کے بغیر اپنا اثر چھوڑتا ہے۔",
  },
};

export function localizeReview<
  T extends { headline: string; body: string; authorName: string },
>(review: T, lang: Language): T {
  if (lang !== "ur") return review;
  const found = SEEDED_REVIEW_MAP_UR[review.headline];
  if (!found) return review;
  return {
    ...review,
    authorName: found.authorName,
    headline: found.headline,
    body: found.body,
  };
}

export function localizeOrderStatus(status: string, lang: Language): string {
  if (lang !== "ur") {
    const map: Record<string, string> = {
      pending: "Pending",
      confirmed: "Confirmed",
      shipped: "Shipped",
      completed: "Completed",
      cancelled: "Cancelled",
    };
    return map[status] ?? status;
  }
  const urMap: Record<string, string> = {
    pending: "زیرِ غور",
    confirmed: "تصدیق شدہ",
    shipped: "روانہ شدہ",
    completed: "مکمل",
    cancelled: "منسوخ شدہ",
  };
  return urMap[status] ?? status;
}

export const UI_TEXT = {
  en: {
    translateBtn: "اردو میں ترجمہ کریں",
    translateBtnTitle: "Translate website to Urdu (اردو)",
    switchedToast: "Switched to English.",
    nav: {
      collection: "Collection",
      parfum: "Parfum",
      oils: "Oils",
      home: "Home",
      sets: "Sets",
      atelier: "Atelier",
      trackOrder: "Track Order",
      concierge: "Concierge",
      mobileShippingDefault: "Free Shipping Rs 10,000+",
      owner: "Owner",
      admin: "Admin",
      editSite: "Edit Site",
      editing: "Editing",
      bag: "Bag",
      searchPlaceholder:
        "Search fragrances or notes (cedar, vetiver, oud, amber)…",
      clear: "Clear",
      allCollection: "All Collection",
      eauDeParfum: "Eau de Parfum",
      perfumeOils: "Perfume Oils",
      ownerSignIn: "Owner Sign In",
      ownerStudio: "Owner Studio",
      exitEditMode: "Exit Edit Mode",
      editLiveSite: "Edit Live Site",
    },
    home: {
      editHero: "Edit Hero",
      archiveEyebrow: "Fragrance Archive",
      collectionHeading: "The Collection",
      collectionIntro:
        "Small-batch eau de parfum, pure botanical oils, and home scents — compounded with quiet restraint.",
      newProduct: "New Product",
      piece: "piece",
      pieces: "pieces",
      sort: "Sort",
      sortFeatured: "Featured",
      sortPriceAsc: "Price: Low–High",
      sortPriceDesc: "Price: High–Low",
      sortNewest: "Newest",
      liveEditBannerStrong: "Live Edit Mode",
      liveEditBannerBody:
        "— Select any card to edit its photo, title, description, or price.",
      done: "Done",
      noProductsTitle: "No fragrances found",
      noProductsBody:
        "Try clearing your filter or searching another botanical note.",
      viewAll: "View All",
      soldOut: "Sold Out",
      draft: "Draft",
      edit: "Edit",
      quickAdd: "Quick Add",
      addToBag: "Add to Bag",
      bestSellersEyebrow: "Best Sellers",
      bestSellersHeading: "Most Loved",
      bestSellersIntro: "Our two most-requested compositions.",
      trustBatch: "Small-batch, slow macerated",
      trustOils: "Alcohol-free perfume oils",
      trustShipping: "Complimentary shipping over Rs 10,000",
      trustFreeDelivery: "Free delivery",
      trustCod: "Cash on delivery",
      trustSample: "Sample vial with every order",
      alcoholFree: "Alcohol-Free",
      purePerfumeOils: "Pure Perfume Oils",
      interiors: "Interiors",
      homeFragrances: "Home Fragrances",
      explore: "Explore",
      editStory: "Edit Story",
      specFormulation: "Formulation",
      specFormulationVal: "Small-batch & slow macerated",
      specConcentration: "Concentration",
      specConcentrationVal: "20–30% EDP & pure oils",
      specPackaging: "Packaging",
      specPackagingVal: "Heavyweight recyclable glass",
      editingOn: "Editing On",
      editPage: "Edit Page",
      add: "Add",
    },
    product: {
      backCollection: "Collection",
      editProduct: "Edit Product",
      changePhoto: "Change Photo",
      addToBag: "Add to Bag",
      soldOut: "Sold Out",
      lowStockNotice: (count: number, freeOver: string) =>
        `Only ${count} remaining in this batch. Complimentary shipping over ${freeOver}.`,
      inStockNotice: (freeOver: string) =>
        `In stock. Complimentary shipping on orders over ${freeOver}.`,
      lowStockFreeDelivery: (count: number) =>
        `Only ${count} remaining in this batch. Free delivery · Cash on delivery.`,
      inStockFreeDelivery: "In stock. Free delivery · Cash on delivery.",
      outOfStockNotice: "Currently resting for the next batch.",
      notesHeading: "Notes",
      top: "Top",
      heart: "Heart",
      base: "Base",
      detailsHeading: "Details",
      longevity: "Longevity",
      sillage: "Sillage",
      family: "Family",
      volume: "Volume",
      impressionsEyebrow: "Client Impressions",
      reviewsHeading: "Reviews",
      outOf5: "out of 5",
      noteSingular: "note",
      notePlural: "notes",
      writeReview: "Write a Review",
      cancel: "Cancel",
      ratingLabel: "Rating",
      nameLabel: "Name *",
      namePlaceholder: "Your name",
      emailPrivateLabel: "Email (Private) *",
      headlineLabel: "Headline (Optional)",
      headlinePlaceholder: "Brief summary",
      impressionLabel: "Your Impression *",
      impressionPlaceholder: "How does this fragrance wear on skin?",
      submitting: "Submitting…",
      postReview: "Post Review",
      noReviewsYet: (title: string) =>
        `No reviews for ${title} yet. Be the first to share an impression.`,
      relatedHeading: "You may also consider",
      viewAll: "View All",
    },
    bag: {
      shoppingBag: "Shopping Bag",
      orderReservation: "Order Reservation",
      orderReceived: "Order Received",
      freeShippingUnlocked:
        "Complimentary shipping & sample vial included",
      addMoreForFree: (amount: string) =>
        `Add ${amount} for complimentary shipping`,
      confirmationEyebrow: "Confirmation",
      thankYou: (name: string) => `Thank you, ${name}`,
      guest: "Guest",
      confirmationBody: (brand: string) =>
        `Your ${brand} selection has been reserved and inventory allocated. Track live status anytime using your reference number.`,
      reference: "Reference",
      promo: "Promo",
      total: "Total",
      trackOrderStatus: "Track Order Status",
      continueShopping: "Continue Shopping",
      checkoutIntro: (brand: string) =>
        `Submit your contact and shipping details to reserve these pieces directly with ${brand}.`,
      fullName: "Full Name *",
      email: "Email *",
      phone: "Phone / WhatsApp *",
      deliveryAddress: "Delivery Address *",
      addressPlaceholder: "Street, apartment, city, postal code",
      noteLabel: "Note or Sample Request (Optional)",
      notePlaceholder: "e.g., Include Amber Wood sample",
      emptyTitle: "Your bag is empty",
      emptyBody:
        "Explore our eau de parfum, pure perfume oils, and home scents.",
      exploreCollection: "Explore Collection",
      qty: "Qty",
      promoPlaceholder: "Promo code (e.g. WELCOME10)",
      apply: "Apply",
      remove: "Remove",
      off: "off",
      subtotal: "Subtotal",
      discount: "Discount",
      shipping: "Shipping",
      complimentary: "Complimentary",
      proceedToOrder: "Proceed to Order Request",
      confirmOrder: "Confirm Order",
    },
    track: {
      backCollection: "Collection",
      eyebrow: "Client Care",
      heading: "Track Your Order",
      subtitle:
        "Enter the reference code from your reservation receipt and the email address used at checkout.",
      refLabel: "Order Reference",
      emailLabel: "Email Address",
      checking: "Checking…",
      checkStatus: "Check Status",
      placedOnFor: (date: string, name: string) =>
        `Placed ${date} for ${name}`,
      steps: {
        pending: "Received",
        confirmed: "Confirmed",
        shipped: "Shipped",
        completed: "Delivered",
      },
      shipmentVia: "Shipment via",
      courier: "Courier",
      items: "Items",
      updates: "Updates",
    },
    contact: {
      backCollection: "Collection",
      eyebrow: "Concierge",
      heading: "Atelier Inquiries",
      subtitle:
        "Reach out for private scent consultations, bespoke gifting, stockist partnerships, or assistance with an existing order.",
      emailLabel: "Email",
      phoneLabel: "Telephone / WhatsApp",
      instagramLabel: "Instagram",
      receivedHeading: "Message Received",
      receivedBody: (brand: string) =>
        `Thank you for writing to ${brand}. Your message is logged with our team and we will respond promptly.`,
      sendAnother: "Send Another Note",
      nameField: "Name *",
      emailField: "Email *",
      phoneField: "Phone (Optional)",
      subjectField: "Subject",
      topicConsultation: "Scent Consultation",
      topicOrder: "Order Assistance",
      topicBespoke: "Gifting & Bespoke",
      topicWholesale: "Wholesale / Stockists",
      topicGeneral: "General Inquiry",
      messageField: "Message *",
      messagePlaceholder: "Tell us what notes you enjoy or how we can help…",
      sending: "Sending…",
      sendInquiry: "Send Inquiry",
    },
    footer: {
      explore: "Explore",
      allFragrances: "All Fragrances",
      theAtelier: "The Atelier",
      rawMaterials: "Raw Materials",
      ownerStudio: "Owner Studio",
      clientCare: "Client Care",
      trackOrder: "Track Order",
      conciergeInquiries: "Concierge & Inquiries",
      newsletter: "Newsletter",
      newsletterBody:
        "Receive notes on new compositions, seasonal editions, and private studio releases.",
      emailPlaceholder: "Email address",
      subscribe: "Subscribe",
      rightsReserved: "All rights reserved.",
      tempIdentity: "Temporary Identity",
      manageStore: "Manage Store",
    },
    notFound: {
      code: "404 · Not Found",
      heading: "Page not found",
      body: "The fragrance or page you requested may have been moved or removed from the collection.",
      returnHome: "Return Home",
    },
    owner: {
      backToStore: "Back to Store",
      ownerStudio: "Private Portal",
      signInDesc:
        "Restricted access for the store owner. Enter your credentials to continue.",
      email: "Email",
      password: "Password",
      signingIn: "Signing In…",
      signIn: "Sign In",
      signOut: "Lock",
      securityNotice:
        "Authorized access only. Failed sign-in attempts are logged and automatically locked.",
      tabs: {
        overview: "Overview",
        products: "Products",
        orders: "Orders",
        identity: "Identity & Monitoring",
        promos: "Promo Codes",
        inbox: "Reviews & Inbox",
        brand: "Brand & Logo",
        homepage: "Hero Banner",
        media: "Media Library",
        security: "Security",
      },
      editLiveSite: "Edit Live Site",
      viewStore: "View Store",
      storeOverview: "Store Overview",
      addProduct: "Add Product",
    },
    assistant: {
      title: "Your Assistant",
      greeting:
        "Hello! Ask me anything about our fragrances, prices, or delivery — I'll guide you.",
      placeholder: "Ask about a fragrance…",
      send: "Send",
      close: "Close chat",
      open: "Chat with Your Assistant",
      thinking: "Thinking…",
      error:
        "Sorry, I couldn't answer just now. Please try again, or email concierge@scentsabad.com.",
      chip1: "Which fragrance lasts longest?",
      chip2: "What is the delivery cost?",
      chip3: "Recommend something woody",
    },
  },
  ur: {
    translateBtn: "English",
    translateBtnTitle: "Switch website language to English",
    switchedToast: "ویب سائٹ اردو میں منتقل کر دی گئی ہے۔",
    nav: {
      collection: "کلیکشن",
      parfum: "پرفیوم",
      oils: "عطر آئلز",
      home: "گھریلو",
      sets: "سیٹس",
      atelier: "کارخانہ",
      trackOrder: "آرڈر ٹریک کریں",
      concierge: "رابطہ سینٹر",
      mobileShippingDefault: "Rs 10,000+ پر مفت ڈیلیوری",
      owner: "مالک اسٹوڈیو",
      admin: "انتظامیہ",
      editSite: "ترمیم کریں",
      editing: "ترمیم جاری",
      bag: "بیگ",
      searchPlaceholder:
        "خوشبو یا اجزاء تلاش کریں (دیودار، عود، عنبر، صندل، خس)…",
      clear: "صاف کریں",
      allCollection: "مکمل کلیکشن",
      eauDeParfum: "او ڈی پرفیوم",
      perfumeOils: "خالص پرفیوم آئلز",
      ownerSignIn: "مالک لاگ اِن",
      ownerStudio: "اونر اسٹوڈیو",
      exitEditMode: "ترمیم بند کریں",
      editLiveSite: "براہِ راست ترمیم کریں",
    },
    home: {
      editHero: "ہیرو بینر میں ترمیم",
      archiveEyebrow: "مجموعۂ خوشبو",
      collectionHeading: "ہماری کلیکشن",
      collectionIntro:
        "چھوٹی مقدار میں تیار کردہ او ڈی پرفیوم، خالص نباتاتی عطر آئلز اور گھریلو خوشبوئیں — مکمل توازن اور نفاست کے ساتھ۔",
      newProduct: "نئی خوشبو شامل کریں",
      piece: "خوشبو",
      pieces: "خوشبوئیں",
      sort: "ترتیب",
      sortFeatured: "منتخب ترتیب",
      sortPriceAsc: "قیمت: کم سے زیادہ",
      sortPriceDesc: "قیمت: زیادہ سے کم",
      sortNewest: "تازہ ترین",
      liveEditBannerStrong: "لائیو ایڈٹ موڈ فعال ہے",
      liveEditBannerBody:
        "— کسی بھی خوشبو کی تصویر، نام، تفصیل یا قیمت بدلنے کے لیے ایڈٹ پر کلک کریں۔",
      done: "مکمل",
      noProductsTitle: "کوئی خوشبو نہیں ملی",
      noProductsBody:
        "فلٹر صاف کریں یا کسی دوسرے جزو کے نام سے تلاش کریں۔",
      viewAll: "تمام خوشبوئیں دیکھیں",
      soldOut: "ختم شد",
      draft: "مسودہ",
      edit: "ترمیم",
      quickAdd: "فوری خریدیں",
      addToBag: "بیگ میں ڈالیں",
      bestSellersEyebrow: "سب سے زیادہ مقبول",
      bestSellersHeading: "سب سے پسندیدہ",
      bestSellersIntro: "ہماری دو سب سے زیادہ مانگی جانے والی خوشبوئیں۔",
      trustBatch: "محدود بیچز، طویل کشید",
      trustOils: "الکحل سے پاک پرفیوم آئلز",
      trustShipping: "Rs 10,000 سے زائد کے آرڈر پر مفت ڈیلیوری",
      trustFreeDelivery: "مفت ڈیلیوری",
      trustCod: "کیش آن ڈیلیوری",
      trustSample: "ہر آرڈر کے ساتھ اعزازی سیمپل وائل",
      alcoholFree: "الکحل سے پاک",
      purePerfumeOils: "خالص پرفیوم آئلز",
      interiors: "اندرونی ماحول",
      homeFragrances: "گھریلو خوشبوئیں",
      explore: "دریافت کریں",
      editStory: "کہانی میں ترمیم",
      specFormulation: "تیاری کا معیار",
      specFormulationVal: "محدود بیچز اور طویل قدرتی کشید",
      specConcentration: "ارتکاز (گاڑھا پن)",
      specConcentrationVal: "20 تا 30 فیصد پرفیوم اور خالص عطر آئلز",
      specPackaging: "بوتل اور پیکجنگ",
      specPackagingVal: "مضبوط اور ری سائیکل شیشے کی بوتلیں",
      editingOn: "ترمیم فعال",
      editPage: "صفحہ بدلیں",
      add: "نیا اضافہ",
    },
    product: {
      backCollection: "واپس کلیکشن",
      editProduct: "پروڈکٹ میں ترمیم",
      changePhoto: "تصویر تبدیل کریں",
      addToBag: "بیگ میں شامل کریں",
      soldOut: "اسٹاک ختم",
      lowStockNotice: (count: number, freeOver: string) =>
        `اس بیچ میں صرف ${count} عدد باقی ہیں۔ ${freeOver} سے زائد کے آرڈر پر مفت ڈیلیوری۔`,
      inStockNotice: (freeOver: string) =>
        `اسٹاک میں دستیاب ہے۔ ${freeOver} سے زائد کے آرڈر پر مفت ڈیلیوری۔`,
      lowStockFreeDelivery: (count: number) =>
        `اس بیچ میں صرف ${count} عدد باقی ہیں۔ مفت ڈیلیوری · کیش آن ڈیلیوری۔`,
      inStockFreeDelivery: "اسٹاک میں دستیاب ہے۔ مفت ڈیلیوری · کیش آن ڈیلیوری۔",
      outOfStockNotice: "اگلے بیچ کی تیاری جاری ہے۔",
      notesHeading: "خوشبو کے مدارج (نوٹس)",
      top: "ابتدائی",
      heart: "درمیانی",
      base: "بنیادی",
      detailsHeading: "خصوصیات",
      longevity: "پائیداری",
      sillage: "پھیلاؤ",
      family: "خاندانِ خوشبو",
      volume: "حجم / مقدار",
      impressionsEyebrow: "خریداروں کے تاثرات",
      reviewsHeading: "تبصرے اور آراء",
      outOf5: "از 5",
      noteSingular: "تبصرہ",
      notePlural: "تبصرے",
      writeReview: "اپنی رائے لکھیں",
      cancel: "منسوخ کریں",
      ratingLabel: "درجہ بندی",
      nameLabel: "آپ کا نام *",
      namePlaceholder: "اپنا نام درج کریں",
      emailPrivateLabel: "ای میل (خفیہ رہے گا) *",
      headlineLabel: "مختصر عنوان (اختیاری)",
      headlinePlaceholder: "اپنے تجربے کا خلاصہ",
      impressionLabel: "آپ کا تاثر *",
      impressionPlaceholder: "یہ خوشبو آپ کو کیسی لگی؟ چند الفاظ لکھیں…",
      submitting: "بھیجا جا رہا ہے…",
      postReview: "تبصرہ شائع کریں",
      noReviewsYet: (title: string) =>
        `${title} کے لیے ابھی کوئی تبصرہ موجود نہیں۔ سب سے پہلے اپنی رائے دیں۔`,
      relatedHeading: "آپ کے لیے مزید انتخاب",
      viewAll: "سب دیکھیں",
    },
    bag: {
      shoppingBag: "شاپنگ بیگ",
      orderReservation: "آرڈر کی بکنگ",
      orderReceived: "آرڈر موصول ہو گیا",
      freeShippingUnlocked: "مفت ڈیلیوری اور اعزازی سیمپل وائل شامل ہے",
      addMoreForFree: (amount: string) =>
        `مفت ڈیلیوری کے لیے مزید ${amount} کی خریداری کریں`,
      confirmationEyebrow: "تصدیق نامہ",
      thankYou: (name: string) => `شکریہ، ${name}`,
      guest: "محترم مہمان",
      confirmationBody: (brand: string) =>
        `${brand} کے ساتھ آپ کا آرڈر محفوظ کر لیا گیا ہے اور اسٹاک مختص ہو چکا ہے۔ اپنے ریفرنس نمبر سے کسی بھی وقت آرڈر ٹریک کریں۔`,
      reference: "ریفرنس نمبر",
      promo: "پرومو کوڈ",
      total: "کل رقم",
      trackOrderStatus: "آرڈر کی صورتحال دیکھیں",
      continueShopping: "خریداری جاری رکھیں",
      checkoutIntro: (brand: string) =>
        `${brand} کے ساتھ اپنا آرڈر بک کرنے کے لیے نیچے رابطہ اور ڈیلیوری کی تفصیلات درج کریں۔`,
      fullName: "مکمل نام *",
      email: "ای میل ایڈریس *",
      phone: "فون / واٹس ایپ نمبر *",
      deliveryAddress: "مکمل ڈیلیوری پتہ *",
      addressPlaceholder: "مکان نمبر، گلی، علاقہ، شہر، پوسٹل کوڈ",
      noteLabel: "خصوصی ہدایت یا سیمپل کی فرمائش (اختیاری)",
      notePlaceholder: "مثلاً: بوئس عنبر کا سیمپل شامل کر دیں",
      emptyTitle: "آپ کا شاپنگ بیگ خالی ہے",
      emptyBody:
        "ہمارے او ڈی پرفیوم، خالص عطر آئلز اور گھریلو خوشبوؤں کا مشاہدہ کریں۔",
      exploreCollection: "کلیکشن دیکھیں",
      qty: "تعداد",
      promoPlaceholder: "پرومو کوڈ (مثلاً WELCOME10)",
      apply: "لاگو کریں",
      remove: "ہٹائیں",
      off: "رعایت",
      subtotal: "ذیلی مجموعہ",
      discount: "رعایت",
      shipping: "ڈیلیوری چارجز",
      complimentary: "مفت",
      proceedToOrder: "آرڈر بکنگ کی طرف بڑھیں",
      confirmOrder: "آرڈر کی تصدیق کریں",
    },
    track: {
      backCollection: "واپس کلیکشن",
      eyebrow: "کسٹمر کیئر",
      heading: "اپنا آرڈر ٹریک کریں",
      subtitle:
        "اپنی رسید پر درج ریفرنس کوڈ اور آرڈر کے وقت استعمال کیا گیا ای میل ایڈریس درج کریں۔",
      refLabel: "آرڈر ریفرنس کوڈ",
      emailLabel: "ای میل ایڈریس",
      checking: "تلاش جاری ہے…",
      checkStatus: "صورتحال معلوم کریں",
      placedOnFor: (date: string, name: string) =>
        `بتاریخ ${date} بنام ${name}`,
      steps: {
        pending: "موصول شدہ",
        confirmed: "تصدیق شدہ",
        shipped: "روانہ شدہ",
        completed: "پہنچا دیا گیا",
      },
      shipmentVia: "کوریئر سروس:",
      courier: "کوریئر",
      items: "شامل مصنوعات",
      updates: "تازہ ترین اپڈیٹس",
    },
    contact: {
      backCollection: "واپس کلیکشن",
      eyebrow: "مشاورت و رہنمائی",
      heading: "اٹیلیئر رابطہ سینٹر",
      subtitle:
        "ذاتی خوشبو کے انتخاب میں مشاورت، خصوصی تحائف، تھوک شراکت داری یا اپنے آرڈر سے متعلق مدد کے لیے ہم سے رابطہ کریں۔",
      emailLabel: "ای میل",
      phoneLabel: "ٹیلی فون / واٹس ایپ",
      instagramLabel: "انسٹاگرام",
      receivedHeading: "آپ کا پیغام موصول ہو گیا",
      receivedBody: (brand: string) =>
        `${brand} سے رابطہ کرنے کا شکریہ۔ آپ کا پیغام ہماری ٹیم کو مل چکا ہے اور ہم جلد جواب دیں گے۔`,
      sendAnother: "نیا پیغام بھیجیں",
      nameField: "آپ کا نام *",
      emailField: "ای میل ایڈریس *",
      phoneField: "فون نمبر (اختیاری)",
      subjectField: "موضوع",
      topicConsultation: "خوشبو کے انتخاب میں مشاورت",
      topicOrder: "آرڈر میں معاونت",
      topicBespoke: "تحائف اور خاص آرڈرز",
      topicWholesale: "ہول سیل / اسٹاکسٹ شراکت",
      topicGeneral: "عمومی معلومات",
      messageField: "آپ کا پیغام *",
      messagePlaceholder:
        "بتائیں آپ کو کس قسم کی خوشبو پسند ہے یا ہم آپ کی کیا مدد کر سکتے ہیں…",
      sending: "بھیجا جا رہا ہے…",
      sendInquiry: "پیغام ارسال کریں",
    },
    footer: {
      explore: "دریافت کریں",
      allFragrances: "تمام خوشبوئیں",
      theAtelier: "دی اٹیلیئر",
      rawMaterials: "خالص اجزاء",
      ownerStudio: "اونر اسٹوڈیو",
      clientCare: "کسٹمر کیئر",
      trackOrder: "آرڈر ٹریک کریں",
      conciergeInquiries: "رابطہ اور مشاورت",
      newsletter: "نیوز لیٹر",
      newsletterBody:
        "نئی خوشبوؤں، موسمی ایڈیشنز اور خصوصی ریلیزز کی اطلاع سب سے پہلے حاصل کریں۔",
      emailPlaceholder: "اپنا ای میل درج کریں",
      subscribe: "سبسکرائب کریں",
      rightsReserved: "جملہ حقوق محفوظ ہیں۔",
      tempIdentity: "عارضی برانڈ شناخت",
      manageStore: "اسٹور منیج کریں",
    },
    notFound: {
      code: "404 · صفحہ نہیں ملا",
      heading: "مطلوبہ صفحہ دستیاب نہیں",
      body: "جس خوشبو یا صفحے کو آپ تلاش کر رہے ہیں وہ منتقل یا ختم کیا جا چکا ہے۔",
      returnHome: "واپس ہوم پیج",
    },
    owner: {
      backToStore: "واپس اسٹور پر جائیں",
      ownerStudio: "نجی پورٹل",
      signInDesc:
        "صرف اسٹور کے مالک کے لیے مخصوص رسائی۔ آگے بڑھنے کے لیے لاگ اِن کریں۔",
      email: "ای میل",
      password: "پاس ورڈ",
      signingIn: "لاگ اِن ہو رہا ہے…",
      signIn: "لاگ اِن کریں",
      signOut: "لاک کریں",
      securityNotice:
        "غیر مجاز رسائی ممنوع ہے۔ غلط پاس ورڈ کی کوششیں ریکارڈ اور خودکار طور پر بلاک کر دی جاتی ہیں۔",
      tabs: {
        overview: "مجموعی جائزہ",
        products: "مصنوعات",
        orders: "آرڈرز",
        identity: "شناخت و سیکیورٹی مانیٹرنگ",
        promos: "پرومو کوڈز",
        inbox: "تبصرے اور پیغامات",
        brand: "برانڈ اور لوگو",
        homepage: "ہیرو بینر",
        media: "میڈیا لائبریری",
        security: "سیکیورٹی",
      },
      editLiveSite: "لائیو سائٹ پر ترمیم",
      viewStore: "اسٹور دیکھیں",
      storeOverview: "اسٹور کا مجموعی جائزہ",
      addProduct: "نئی پروڈکٹ شامل کریں",
    },
    assistant: {
      title: "آپ کا معاون",
      greeting:
        "السلام علیکم! خوشبوؤں، قیمتوں یا ڈیلیوری کے بارے میں کچھ بھی پوچھیں — میں رہنمائی کروں گا۔",
      placeholder: "کسی خوشبو کے بارے میں پوچھیں…",
      send: "بھیجیں",
      close: "چیٹ بند کریں",
      open: "اپنے معاون سے چیٹ کریں",
      thinking: "سوچ رہا ہوں…",
      error:
        "معذرت، ابھی جواب نہیں دے سکا۔ دوبارہ کوشش کریں یا concierge@scentsabad.com پر ای میل کریں۔",
      chip1: "کون سی خوشبو سب سے زیادہ دیر تک رہتی ہے؟",
      chip2: "ڈیلیوری کی قیمت کیا ہے؟",
      chip3: "لکڑی کی خوشبو والی کوئی چیز تجویز کریں",
    },
  },
} as const;
