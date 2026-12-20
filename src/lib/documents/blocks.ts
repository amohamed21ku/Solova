import { priceTableKind } from "./calc";
import {
  type BillingCycle,
  type DocLang,
  type DocLine,
  type DocSection,
  type ListStyle,
  type Translations,
} from "./types";

/**
 * Ready-made content for quotations and invoices: text blocks (scope of work,
 * timeline…), terms clauses, and starting points that combine them with a
 * price table. Every text exists in English, Turkish and Arabic, so a document
 * started from these prints in all three.
 *
 * The texts are starting points to adapt, not legal advice.
 */

type Text3 = { en: string; tr: string; ar: string };
const t3 = (en: string, tr: string, ar: string): Text3 => ({ en, tr, ar });

const LANGS = ["en", "tr", "ar"] as const;
const keyOf = (lang: DocLang) => lang.toLowerCase() as (typeof LANGS)[number];

/** Base text in `lang`, the other two languages as translations. */
function localise<F extends string>(
  fields: Partial<Record<F, Text3 | undefined>>,
  lang: DocLang,
): { base: Partial<Record<F, string>>; translations: Translations<F> } {
  const main = keyOf(lang);
  const base: Partial<Record<F, string>> = {};
  const translations: Translations<F> = {};
  for (const field of Object.keys(fields) as F[]) {
    const text = fields[field];
    if (!text) continue;
    base[field] = text[main];
    for (const other of LANGS) {
      if (other === main) continue;
      translations[other] = { ...translations[other], [field]: text[other] } as Partial<Record<F, string>>;
    }
  }
  return { base, translations };
}

// ── text blocks ──────────────────────────────────────────────────────────────

interface ItemSeed {
  text: Text3;
  details?: Text3;
  /** LABELS blocks: what stands beside the item. */
  label?: Text3;
}

export interface ContentBlock {
  key: string;
  /** Name in the app. */
  name: string;
  description: string;
  listStyle: ListStyle;
  title: Text3;
  intro?: Text3;
  items: ItemSeed[];
}

const SCOPE = t3("Scope of work", "Hizmet kapsamı", "نطاق العمل");

export const CONTENT_BLOCKS: ContentBlock[] = [
  {
    key: "scope",
    name: "Scope of work",
    description: "A numbered list to fill in",
    listStyle: "NUMBERED",
    title: SCOPE,
    items: [],
  },
  {
    key: "scope-support",
    name: "Scope: system support",
    description: "Maintenance, training, reports, backups",
    listStyle: "NUMBERED",
    title: SCOPE,
    items: [
      {
        text: t3("System maintenance", "Sistem bakımı", "صيانة النظام"),
        details: t3(
          "Fixing errors, applying updates and keeping the system running.",
          "Hataların giderilmesi, güncellemelerin yapılması ve sistemin çalışır durumda tutulması.",
          "إصلاح الأخطاء وتطبيق التحديثات والحفاظ على عمل النظام.",
        ),
      },
      {
        text: t3("User support", "Kullanıcı desteği", "دعم المستخدمين"),
        details: t3(
          "Answering questions by phone, email and remote connection during working hours.",
          "Mesai saatlerinde telefon, e-posta ve uzaktan bağlantı ile soruların yanıtlanması.",
          "الرد على الاستفسارات هاتفياً وبالبريد الإلكتروني وعن بُعد خلال ساعات العمل.",
        ),
      },
      {
        text: t3("Training", "Eğitim", "التدريب"),
        details: t3(
          "Training for new staff and for new features.",
          "Yeni personel ve yeni özellikler için eğitim.",
          "تدريب الموظفين الجدد وشرح الميزات الجديدة.",
        ),
      },
      {
        text: t3("Reports and small adjustments", "Raporlar ve küçük düzenlemeler", "التقارير والتعديلات البسيطة"),
        details: t3(
          "Changes to existing screens, forms and reports.",
          "Mevcut ekran, form ve raporlarda değişiklikler.",
          "تعديل الشاشات والنماذج والتقارير الحالية.",
        ),
      },
      {
        text: t3("Backups and security", "Yedekleme ve güvenlik", "النسخ الاحتياطي والأمان"),
        details: t3(
          "Regular backups, access rights and monitoring.",
          "Düzenli yedekleme, kullanıcı yetkileri ve izleme.",
          "نسخ احتياطي منتظم وإدارة الصلاحيات والمراقبة.",
        ),
      },
    ],
  },
  {
    key: "scope-software",
    name: "Scope: website or software",
    description: "Analysis, design, development, testing, launch",
    listStyle: "NUMBERED",
    title: SCOPE,
    items: [
      {
        text: t3("Analysis", "Analiz", "التحليل"),
        details: t3(
          "Agreeing on requirements, user roles and workflows.",
          "İhtiyaçların, kullanıcı rollerinin ve iş akışlarının belirlenmesi.",
          "تحديد المتطلبات وأدوار المستخدمين وسير العمل.",
        ),
      },
      {
        text: t3("Design", "Tasarım", "التصميم"),
        details: t3(
          "Screen designs for desktop and mobile, with two rounds of revisions.",
          "Masaüstü ve mobil ekran tasarımları, iki revizyon hakkı ile.",
          "تصميم الشاشات للحاسوب والجوال مع جولتين من التعديلات.",
        ),
      },
      {
        text: t3("Development", "Geliştirme", "التطوير"),
        details: t3(
          "Building the approved screens, the admin panel and the agreed integrations.",
          "Onaylanan ekranların, yönetim panelinin ve kararlaştırılan entegrasyonların geliştirilmesi.",
          "برمجة الشاشات المعتمدة ولوحة الإدارة والتكاملات المتفق عليها.",
        ),
      },
      {
        text: t3("Testing", "Test", "الاختبار"),
        details: t3(
          "Testing on current browsers and devices, and fixing what is found.",
          "Güncel tarayıcı ve cihazlarda test ve bulunan hataların giderilmesi.",
          "الاختبار على المتصفحات والأجهزة الحديثة وإصلاح ما يظهر من أخطاء.",
        ),
      },
      {
        text: t3("Launch and handover", "Yayına alma ve teslim", "الإطلاق والتسليم"),
        details: t3(
          "Going live, training and delivery of access details.",
          "Yayına alma, eğitim ve erişim bilgilerinin teslimi.",
          "النشر والتدريب وتسليم بيانات الدخول.",
        ),
      },
    ],
  },
  {
    key: "scope-app",
    name: "Scope: mobile app",
    description: "iOS and Android app with admin panel",
    listStyle: "NUMBERED",
    title: SCOPE,
    items: [
      {
        text: t3("App design", "Uygulama tasarımı", "تصميم التطبيق"),
        details: t3(
          "User flows and screen designs for iOS and Android.",
          "iOS ve Android için kullanıcı akışları ve ekran tasarımları.",
          "مسارات الاستخدام وتصميم الشاشات لنظامي iOS وAndroid.",
        ),
      },
      {
        text: t3("App development", "Uygulama geliştirme", "تطوير التطبيق"),
        details: t3(
          "One app for iOS and Android with the agreed features.",
          "Kararlaştırılan özelliklerle iOS ve Android uygulaması.",
          "تطبيق لنظامي iOS وAndroid بالميزات المتفق عليها.",
        ),
      },
      {
        text: t3("Server and admin panel", "Sunucu ve yönetim paneli", "الخادم ولوحة الإدارة"),
        details: t3(
          "Managing users, content and notifications.",
          "Kullanıcı, içerik ve bildirim yönetimi.",
          "إدارة المستخدمين والمحتوى والإشعارات.",
        ),
      },
      {
        text: t3("Store release", "Mağaza yayını", "النشر في المتاجر"),
        details: t3(
          "Preparing the listings and submitting to the App Store and Google Play.",
          "App Store ve Google Play sayfalarının hazırlanması ve gönderimi.",
          "إعداد صفحات التطبيق وإرساله إلى App Store وGoogle Play.",
        ),
      },
    ],
  },
  {
    key: "intro",
    name: "Introduction",
    description: "A few opening sentences",
    listStyle: "PLAIN",
    title: t3("Introduction", "Giriş", "مقدمة"),
    intro: t3(
      "Thank you for your interest in working with us. This quotation describes the work we propose, what it includes and what it costs.",
      "Bizimle çalışmaya gösterdiğiniz ilgi için teşekkür ederiz. Bu teklif, önerdiğimiz çalışmayı, kapsamını ve ücretini açıklar.",
      "نشكركم على اهتمامكم بالعمل معنا. يوضح هذا العرض العمل المقترح وما يشمله وتكلفته.",
    ),
    items: [],
  },
  {
    key: "deliverables",
    name: "Deliverables",
    description: "What the client receives, with check marks",
    listStyle: "CHECKS",
    title: t3("Deliverables", "Teslim edilecekler", "التسليمات"),
    items: [
      { text: t3("Working system, installed and configured", "Kurulumu ve ayarları yapılmış çalışan sistem", "نظام جاهز للعمل مثبّت ومُعدّ") },
      { text: t3("Access details and admin accounts", "Erişim bilgileri ve yönetici hesapları", "بيانات الدخول وحسابات الإدارة") },
      { text: t3("Training session", "Eğitim oturumu", "جلسة تدريبية") },
      { text: t3("User guide", "Kullanım kılavuzu", "دليل الاستخدام") },
    ],
  },
  {
    key: "timeline",
    name: "Timeline",
    description: "Phases with dates or weeks",
    listStyle: "LABELS",
    title: t3("Timeline", "Zaman planı", "الجدول الزمني"),
    items: [
      { label: t3("Week 1", "1. hafta", "الأسبوع 1"), text: t3("Analysis and plan", "Analiz ve planlama", "التحليل والتخطيط") },
      { label: t3("Weeks 2–3", "2–3. hafta", "الأسبوع 2–3"), text: t3("Design and approval", "Tasarım ve onay", "التصميم والاعتماد") },
      { label: t3("Weeks 4–7", "4–7. hafta", "الأسبوع 4–7"), text: t3("Development", "Geliştirme", "التطوير") },
      { label: t3("Week 8", "8. hafta", "الأسبوع 8"), text: t3("Testing, training and launch", "Test, eğitim ve yayına alma", "الاختبار والتدريب والإطلاق") },
    ],
  },
  {
    key: "payments",
    name: "Payment schedule",
    description: "Instalments and when they are due",
    listStyle: "LABELS",
    title: t3("Payment schedule", "Ödeme planı", "جدول الدفعات"),
    items: [
      { label: t3("40%", "%40", "40%"), text: t3("On acceptance of this quotation", "Teklif onaylandığında", "عند الموافقة على هذا العرض") },
      { label: t3("40%", "%40", "40%"), text: t3("On approval of the test version", "Test sürümü onaylandığında", "عند اعتماد النسخة التجريبية") },
      { label: t3("20%", "%20", "20%"), text: t3("On launch and handover", "Yayına alma ve teslimde", "عند الإطلاق والتسليم") },
    ],
  },
  {
    key: "exclusions",
    name: "Not included",
    description: "What the price does not cover",
    listStyle: "CROSSES",
    title: t3("Not included", "Kapsam dışı", "غير مشمول"),
    items: [
      { text: t3("Hosting, domain, licence and store fees", "Barındırma, alan adı, lisans ve mağaza ücretleri", "رسوم الاستضافة والنطاق والتراخيص والمتاجر") },
      { text: t3("Writing, translating and photographing content", "İçerik yazımı, çeviri ve fotoğraf çekimi", "كتابة المحتوى وترجمته وتصويره") },
      { text: t3("New features outside the scope of work", "Hizmet kapsamı dışındaki yeni özellikler", "الميزات الجديدة خارج نطاق العمل") },
    ],
  },
  {
    key: "client-duties",
    name: "What we need from you",
    description: "The client's side of the work",
    listStyle: "BULLETS",
    title: t3("What we need from you", "Sizden beklediklerimiz", "المطلوب منكم"),
    items: [
      { text: t3("One contact person who can decide and approve", "Karar ve onay yetkisi olan bir iletişim kişisi", "شخص مسؤول يملك صلاحية القرار والاعتماد") },
      { text: t3("Content, logos and access to existing systems on time", "İçerik, logo ve mevcut sistemlere erişimin zamanında sağlanması", "توفير المحتوى والشعارات والوصول إلى الأنظمة الحالية في الوقت المحدد") },
      { text: t3("Feedback within five working days", "Beş iş günü içinde geri bildirim", "إرسال الملاحظات خلال خمسة أيام عمل") },
    ],
  },
  {
    key: "warranty",
    name: "Support and warranty",
    description: "What happens after delivery",
    listStyle: "BULLETS",
    title: t3("Support and warranty", "Destek ve garanti", "الدعم والضمان"),
    items: [
      { text: t3("Errors in the delivered work are fixed free of charge for 3 months after launch", "Teslim edilen işteki hatalar yayından sonra 3 ay boyunca ücretsiz giderilir", "تُصلح الأخطاء في العمل المسلَّم مجاناً لمدة 3 أشهر بعد الإطلاق") },
      { text: t3("The warranty does not cover changes made by others", "Garanti, başkaları tarafından yapılan değişiklikleri kapsamaz", "لا يشمل الضمان التعديلات التي يجريها الآخرون") },
      { text: t3("Support continues after the warranty with a monthly agreement", "Garanti sonrasında destek aylık anlaşma ile devam eder", "يستمر الدعم بعد فترة الضمان باتفاق شهري") },
    ],
  },
  {
    key: "service-levels",
    name: "Response times",
    description: "How fast you answer, by urgency",
    listStyle: "LABELS",
    title: t3("Response times", "Yanıt süreleri", "أوقات الاستجابة"),
    items: [
      {
        label: t3("System down", "Sistem çalışmıyor", "توقف النظام"),
        text: t3("Response within 2 working hours", "2 mesai saati içinde yanıt", "الاستجابة خلال ساعتي عمل"),
      },
      {
        label: t3("Work affected", "İş etkileniyor", "تأثر العمل"),
        text: t3("Response within 1 working day", "1 iş günü içinde yanıt", "الاستجابة خلال يوم عمل واحد"),
      },
      {
        label: t3("Question or request", "Soru veya talep", "استفسار أو طلب"),
        text: t3("Response within 2 working days", "2 iş günü içinde yanıt", "الاستجابة خلال يومي عمل"),
      },
    ],
  },
  {
    key: "text",
    name: "Text",
    description: "An empty heading and paragraph",
    listStyle: "PLAIN",
    title: t3("", "", ""),
    items: [],
  },
];

const PRICED: DocLine = {
  description: "",
  details: null,
  unit: null,
  quantity: 1,
  unitPriceMinor: 0,
  discountPct: 0,
  cycle: "ONE_TIME",
  intervalCount: 1,
  startDate: null,
  endDate: null,
  periodText: null,
  isIncluded: false,
  taxEnabled: true,
  taxRatePct: 20,
  perBranch: false,
};

/** A text block as a document section, written in `lang` and translated to the others. */
export function blockToSection(block: ContentBlock, lang: DocLang): DocSection {
  const head = localise<"title" | "description">({ title: block.title, description: block.intro }, lang);
  return {
    kind: "CONTENT",
    title: head.base.title ?? "",
    description: head.base.description ?? null,
    optionRule: "ANY",
    listStyle: block.listStyle,
    translations: head.translations,
    lines: block.items.map((item) => {
      const { base, translations } = localise<"description" | "details" | "periodText">(
        { description: item.text, details: item.details, periodText: item.label },
        lang,
      );
      return {
        ...PRICED,
        isIncluded: true,
        description: base.description ?? "",
        details: base.details ?? null,
        periodText: base.periodText ?? null,
        translations,
      };
    }),
  };
}

// ── terms ────────────────────────────────────────────────────────────────────

export interface TermClause {
  key: string;
  name: string;
  text: Text3;
  /** Only makes sense on this kind. */
  only?: "QUOTATION" | "INVOICE";
}

/** `{due}` is replaced with the workspace's payment period in days. */
export const TERM_CLAUSES: TermClause[] = [
  {
    key: "validity",
    name: "Validity",
    only: "QUOTATION",
    text: t3(
      "This quotation is valid until the date shown above.",
      "Bu teklif yukarıda belirtilen tarihe kadar geçerlidir.",
      "هذا العرض صالح حتى التاريخ المذكور أعلاه.",
    ),
  },
  {
    key: "vat",
    name: "VAT (KDV)",
    text: t3(
      "Prices in the table exclude VAT; VAT is added in the total.",
      "Tablodaki fiyatlara KDV dahil değildir; KDV toplamda eklenmiştir.",
      "الأسعار في الجدول لا تشمل ضريبة القيمة المضافة، وتُضاف الضريبة في الإجمالي.",
    ),
  },
  {
    key: "payment",
    name: "Payment period",
    text: t3(
      "Invoices are payable within {due} days of the invoice date.",
      "Faturalar, fatura tarihinden itibaren {due} gün içinde ödenir.",
      "تُسدَّد الفواتير خلال {due} يوماً من تاريخ الفاتورة.",
    ),
  },
  {
    key: "monthly",
    name: "Monthly invoicing",
    only: "QUOTATION",
    text: t3(
      "Monthly services are invoiced at the start of each month.",
      "Aylık hizmetler her ayın başında faturalandırılır.",
      "تُصدر فواتير الخدمات الشهرية في بداية كل شهر.",
    ),
  },
  {
    key: "exchange",
    name: "Payment in Turkish lira",
    text: t3(
      "Payments in Turkish lira are converted at the Central Bank of Türkiye selling rate on the payment date.",
      "Türk lirası ile yapılan ödemelerde, ödeme günündeki TCMB döviz satış kuru esas alınır.",
      "تُحسب المدفوعات بالليرة التركية وفق سعر البيع لدى البنك المركزي التركي في يوم الدفع.",
    ),
  },
  {
    key: "late",
    name: "Late payment",
    text: t3(
      "Work may be paused while an invoice is overdue.",
      "Vadesi geçmiş fatura bulunduğu sürece çalışmalar durdurulabilir.",
      "يجوز إيقاف العمل مؤقتاً عند تأخر سداد أي فاتورة.",
    ),
  },
  {
    key: "changes",
    name: "Work outside the scope",
    only: "QUOTATION",
    text: t3(
      "Work outside the scope above is quoted separately and starts after written approval.",
      "Yukarıdaki kapsam dışındaki işler ayrıca fiyatlandırılır ve yazılı onaydan sonra başlar.",
      "تُسعَّر الأعمال خارج النطاق أعلاه بشكل منفصل وتبدأ بعد موافقة خطية.",
    ),
  },
  {
    key: "third-party",
    name: "Third-party costs",
    only: "QUOTATION",
    text: t3(
      "Licences, hosting, domains and other third-party costs are paid by the client.",
      "Lisans, barındırma, alan adı ve diğer üçüncü taraf ücretleri müşteriye aittir.",
      "يتحمل العميل رسوم التراخيص والاستضافة والنطاقات وسائر تكاليف الأطراف الأخرى.",
    ),
  },
  {
    key: "delays",
    name: "Delays",
    only: "QUOTATION",
    text: t3(
      "Delivery dates move by the time spent waiting for content, access or approval from the client.",
      "Müşteriden beklenen içerik, erişim veya onay geciktiğinde teslim tarihleri aynı süre kadar ertelenir.",
      "تُمدَّد مواعيد التسليم بقدر مدة انتظار المحتوى أو صلاحيات الوصول أو الموافقات من العميل.",
    ),
  },
  {
    key: "acceptance",
    name: "Acceptance of the work",
    only: "QUOTATION",
    text: t3(
      "Delivered work counts as accepted if no written objection is made within 7 days.",
      "Teslim edilen iş, 7 gün içinde yazılı itiraz yapılmazsa kabul edilmiş sayılır.",
      "يُعدّ العمل المسلَّم مقبولاً ما لم يُقدَّم اعتراض خطي خلال 7 أيام.",
    ),
  },
  {
    key: "ownership",
    name: "Ownership",
    only: "QUOTATION",
    text: t3(
      "Rights to the delivered work pass to the client once it is paid in full.",
      "Teslim edilen işin hakları, bedelin tamamı ödendiğinde müşteriye geçer.",
      "تنتقل حقوق العمل المسلَّم إلى العميل بعد سداد كامل المبلغ.",
    ),
  },
  {
    key: "confidentiality",
    name: "Confidentiality",
    only: "QUOTATION",
    text: t3(
      "Both parties keep each other's business information confidential.",
      "Taraflar birbirlerinin ticari bilgilerini gizli tutar.",
      "يلتزم الطرفان بالحفاظ على سرية معلومات الطرف الآخر التجارية.",
    ),
  },
  {
    key: "cancellation",
    name: "Cancelling a monthly service",
    only: "QUOTATION",
    text: t3(
      "Either party may end a monthly service with 30 days' written notice.",
      "Aylık hizmet, 30 gün önceden yazılı bildirimle taraflarca sonlandırılabilir.",
      "يحق لأي من الطرفين إنهاء الخدمة الشهرية بإشعار خطي قبل 30 يوماً.",
    ),
  },
  {
    key: "law",
    name: "Governing law",
    only: "QUOTATION",
    text: t3(
      "Turkish law applies, and the courts of Istanbul have jurisdiction.",
      "Türk hukuku uygulanır; İstanbul mahkemeleri yetkilidir.",
      "يُطبَّق القانون التركي وتختص محاكم إسطنبول بالنظر في أي نزاع.",
    ),
  },
  {
    key: "reference",
    name: "Transfer reference",
    only: "INVOICE",
    text: t3(
      "Please write the invoice number in the transfer description.",
      "Lütfen havale açıklamasına fatura numarasını yazınız.",
      "يرجى كتابة رقم الفاتورة في وصف التحويل.",
    ),
  },
];

/** Clauses for one kind of document, with `{due}` filled in. */
export function termClauses(kind: "QUOTATION" | "INVOICE", dueDays: number): TermClause[] {
  const fill = (s: string) => s.replace("{due}", String(dueDays));
  return TERM_CLAUSES.filter((c) => !c.only || c.only === kind).map((c) => ({
    ...c,
    text: t3(fill(c.text.en), fill(c.text.tr), fill(c.text.ar)),
  }));
}

export const clauseText = (clause: TermClause, lang: DocLang): string => clause.text[keyOf(lang)];

/**
 * An accepted quotation's terms for its invoice: ready-made clauses about the
 * offer itself ("valid until…") are left out, everything else stays as written.
 */
export function termsForInvoice(terms: string | null | undefined): string | null {
  const kept = (terms ?? "")
    .split("\n")
    .filter((line) => !TERM_CLAUSES.some((c) => c.only === "QUOTATION" && isClause(c, line)));
  return kept.join("\n").trim() || null;
}

/** Whether a line is this clause, in any language and with any number of days. */
function isClause(clause: TermClause, line: string): boolean {
  return LANGS.some((lang) =>
    new RegExp(`^${escapeRe(clause.text[lang]).replace("\\{due\\}", "\\d+")}$`).test(line.trim()),
  );
}

// ── starting points ──────────────────────────────────────────────────────────

interface LineSeed {
  text: Text3;
  details?: Text3;
  unit?: Text3;
  cycle?: BillingCycle;
  perBranch?: boolean;
  perUse?: boolean;
  /** Print this month as the period ("December 2026"). */
  currentMonth?: boolean;
}

export interface Starter {
  key: string;
  kind: "QUOTATION" | "INVOICE";
  name: string;
  description: string;
  /** Block keys; "price" places the price table. */
  blocks: string[];
  lines: LineSeed[];
  terms: string[];
  signature?: boolean;
}

const SERVICE = t3("Monthly service", "Aylık hizmet", "خدمة شهرية");
const BRANCH = t3("Monthly service per branch", "Şube başına aylık hizmet", "خدمة شهرية لكل فرع");
const HOUR = t3("hour", "saat", "ساعة");
const TRANSACTION = t3("transaction", "işlem", "معاملة");
/** What else a price is often per; known here, so it needs no translating. */
const UNITS = [
  t3("order", "sipariş", "طلب"),
  t3("user", "kullanıcı", "مستخدم"),
  t3("device", "cihaz", "جهاز"),
  t3("message", "mesaj", "رسالة"),
  t3("license", "lisans", "ترخيص"),
];

export const STARTERS: Starter[] = [
  {
    key: "q-monthly",
    kind: "QUOTATION",
    name: "Monthly service",
    description: "Scope of work, a monthly price and terms",
    blocks: ["scope-support", "price"],
    lines: [{ text: SERVICE, cycle: "MONTHLY" }],
    terms: ["validity", "vat", "monthly", "payment", "changes", "cancellation"],
  },
  {
    key: "q-project",
    kind: "QUOTATION",
    name: "One-off project",
    description: "Scope, deliverables, timeline, price, instalments, signature",
    blocks: ["intro", "scope-software", "deliverables", "timeline", "price", "payments", "exclusions"],
    lines: [{ text: t3("Project delivery", "Proje teslimi", "تنفيذ المشروع") }],
    terms: ["validity", "vat", "payment", "changes", "third-party", "delays", "acceptance", "ownership"],
    signature: true,
  },
  {
    key: "q-branch",
    kind: "QUOTATION",
    name: "Price per branch",
    description: "Set-up fee and a monthly price for each branch",
    blocks: ["scope-support", "price"],
    lines: [
      { text: t3("Set-up", "Kurulum", "الإعداد والتركيب") },
      { text: BRANCH, cycle: "MONTHLY", perBranch: true },
    ],
    terms: ["validity", "vat", "monthly", "payment", "changes", "cancellation"],
  },
  {
    key: "q-hourly",
    kind: "QUOTATION",
    name: "Hourly rate",
    description: "Work charged by the hour as it happens",
    blocks: ["scope", "price"],
    lines: [
      {
        text: t3("Development and support", "Geliştirme ve destek", "التطوير والدعم"),
        details: t3("Charged for the hours worked.", "Çalışılan saat kadar ücretlendirilir.", "تُحتسب حسب الساعات المنجزة."),
        unit: HOUR,
        cycle: "ON_DEMAND",
      },
    ],
    terms: ["validity", "vat", "payment"],
  },
  {
    key: "q-usage",
    kind: "QUOTATION",
    name: "Price per use",
    description: "A price per transaction, order or user, billed monthly",
    blocks: ["scope", "price"],
    lines: [
      {
        text: t3("Service fee", "Hizmet bedeli", "رسوم الخدمة"),
        details: t3(
          "Billed each month for the number recorded that month.",
          "Her ay, o ay kaydedilen adet üzerinden faturalandırılır.",
          "تُصدر الفاتورة كل شهر بحسب العدد المسجّل في ذلك الشهر.",
        ),
        unit: TRANSACTION,
        cycle: "MONTHLY",
        perUse: true,
      },
    ],
    terms: ["validity", "vat", "payment"],
  },
  {
    key: "q-price",
    kind: "QUOTATION",
    name: "Prices only",
    description: "One price table and short terms",
    blocks: ["price"],
    lines: [],
    terms: ["validity", "vat", "payment"],
  },
  { key: "q-blank", kind: "QUOTATION", name: "Blank", description: "An empty price table", blocks: ["price"], lines: [], terms: [] },
  {
    key: "i-monthly",
    kind: "INVOICE",
    name: "Monthly service",
    description: "This month's fee",
    blocks: ["price"],
    lines: [{ text: SERVICE, currentMonth: true }],
    terms: ["payment", "reference"],
  },
  {
    key: "i-project",
    kind: "INVOICE",
    name: "Project payment",
    description: "One instalment of a project",
    blocks: ["price"],
    lines: [
      {
        text: t3("Project payment", "Proje ödemesi", "دفعة المشروع"),
        details: t3("First instalment", "Birinci taksit", "الدفعة الأولى"),
      },
    ],
    terms: ["payment", "reference"],
  },
  {
    key: "i-hours",
    kind: "INVOICE",
    name: "Hours worked",
    description: "Hours × rate",
    blocks: ["price"],
    lines: [{ text: t3("Development and support", "Geliştirme ve destek", "التطوير والدعم"), unit: HOUR, currentMonth: true }],
    terms: ["payment", "reference"],
  },
  {
    key: "i-branch",
    kind: "INVOICE",
    name: "Per branch",
    description: "This month's fee × number of branches",
    blocks: ["price"],
    lines: [{ text: BRANCH, perBranch: true, currentMonth: true }],
    terms: ["payment", "reference"],
  },
  { key: "i-blank", kind: "INVOICE", name: "Blank", description: "An empty price table", blocks: ["price"], lines: [], terms: [] },
];

const monthName = (date: Date): Text3 => {
  const of = (locale: string) =>
    new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
  return t3(of("en-GB"), of("tr-TR"), of("ar-EG-u-nu-latn"));
};

export interface StarterContent {
  sections: DocSection[];
  terms: string;
  termsTranslations: Translations<"terms">;
  signature: boolean;
}

/** The content a starting point puts into a new document. */
export function starterContent(
  starter: Starter,
  opts: { lang: DocLang; taxRatePct: number; dueDays: number; date: Date },
): StarterContent {
  const { lang } = opts;
  const lines = starter.lines.map((seed): DocLine => {
    const { base, translations } = localise<"description" | "details" | "unit" | "periodText">(
      {
        description: seed.text,
        details: seed.details,
        unit: seed.unit,
        periodText: seed.currentMonth ? monthName(opts.date) : undefined,
      },
      lang,
    );
    return {
      ...PRICED,
      taxRatePct: opts.taxRatePct,
      cycle: seed.cycle ?? "ONE_TIME",
      perBranch: seed.perBranch ?? false,
      perUse: seed.perUse ?? false,
      description: base.description ?? "",
      details: base.details ?? null,
      unit: base.unit ?? null,
      periodText: base.periodText ?? null,
      translations,
    };
  });
  const price: DocSection = {
    kind: starter.kind === "INVOICE" ? "STANDARD" : priceTableKind(lines),
    // Next to other blocks the table needs a heading; alone it speaks for itself.
    ...(starter.blocks.length > 1
      ? (({ base, translations }) => ({ title: base.title, translations }))(
          localise<"title">({ title: t3("Price", "Fiyat", "السعر") }, lang),
        )
      : { title: "" }),
    description: null,
    optionRule: "ANY",
    lines,
  };
  const clauses = termClauses(starter.kind, opts.dueDays).filter((c) => starter.terms.includes(c.key));
  const terms = localise<"terms">(
    clauses.length
      ? {
          terms: t3(
            clauses.map((c) => c.text.en).join("\n"),
            clauses.map((c) => c.text.tr).join("\n"),
            clauses.map((c) => c.text.ar).join("\n"),
          ),
        }
      : {},
    lang,
  );
  return {
    sections: starter.blocks.map((key) =>
      key === "price" ? price : blockToSection(CONTENT_BLOCKS.find((b) => b.key === key)!, lang),
    ),
    terms: terms.base.terms ?? "",
    termsTranslations: terms.translations,
    signature: starter.signature ?? false,
  };
}

// ── finding the translation of a ready-made text ─────────────────────────────

const ALL_TEXTS: Text3[] = [
  ...CONTENT_BLOCKS.flatMap((b) => [
    b.title,
    b.intro,
    ...b.items.flatMap((i) => [i.text, i.details, i.label]),
  ]),
  ...STARTERS.flatMap((s) => s.lines.flatMap((l) => [l.text, l.details, l.unit])),
  ...TERM_CLAUSES.map((c) => c.text),
  ...UNITS,
  t3("Price", "Fiyat", "السعر"),
].filter((t): t is Text3 => Boolean(t?.en));

const INDEX = Object.fromEntries(
  LANGS.map((lang) => [lang, new Map(ALL_TEXTS.map((t) => [t[lang], t]))]),
) as Record<(typeof LANGS)[number], Map<string, Text3>>;

const MONTHS = Array.from({ length: 12 }, (_, m) => {
  const bare = monthName(new Date(Date.UTC(2000, m, 1)));
  return t3(bare.en.replace(" 2000", ""), bare.tr.replace(" 2000", ""), bare.ar.replace(" 2000", ""));
});

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The ready-made text's version in another language; null for anything else. */
export function translateReadyText(text: string, from: DocLang, to: DocLang): string | null {
  const value = text.trim();
  if (!value) return null;
  const a = keyOf(from);
  const b = keyOf(to);
  const exact = INDEX[a].get(value);
  if (exact) return exact[b];
  // "December 2026"
  const month = /^(\S+) (\d{4})$/.exec(value);
  if (month) {
    const found = MONTHS.find((m) => m[a] === month[1]);
    return found ? `${found[b]} ${month[2]}` : null;
  }
  // Clauses with a number in them: "… within 14 days …"
  for (const { text: clause } of TERM_CLAUSES) {
    if (!clause[a].includes("{due}")) continue;
    const days = new RegExp(`^${escapeRe(clause[a]).replace("\\{due\\}", "(\\d+)")}$`).exec(value);
    if (days) return clause[b].replace("{due}", days[1]!);
  }
  return null;
}

/**
 * Multi-line text (terms): ready-made lines are translated, the person's own
 * lines stay as written. Null when no line is ready-made.
 */
export function translateReadyLines(text: string, from: DocLang, to: DocLang): string | null {
  let any = false;
  const lines = text.split("\n").map((line) => {
    const translated = translateReadyText(line, from, to);
    if (translated) any = true;
    return translated ?? line;
  });
  return any ? lines.join("\n") : null;
}

/** "Monthly service per branch" for `date`'s month, as an invoice line's texts. */
export function branchChargeText(lang: DocLang, date: Date) {
  return localise<"description" | "periodText">({ description: BRANCH, periodText: monthName(date) }, lang);
}
