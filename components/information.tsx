"use client";

import Link from "next/link";
import { Breadcrumb } from "./catalogue";
import { LocationDetails } from "./shell";
import { useStore } from "./store";

const policies = {
  privacy: [
    ["Order and enquiry information", "ఆర్డర్ మరియు విచారణ సమాచారం",
      "The store uses the contact details, order items and service instructions you provide to respond and fulfil your request. This site stores guest cart items and your language preference in your browser.",
      "మీ అభ్యర్థనకు స్పందించి సేవ అందించడానికి దుకాణం మీరు ఇచ్చిన సంప్రదింపు వివరాలు, ఆర్డర్ వస్తువులు మరియు సూచనలను ఉపయోగిస్తుంది. కార్ట్ వస్తువులు, భాషా ప్రాధాన్యత మీ బ్రౌజర్‌లో నిల్వ ఉంటాయి."],
    ["Printing files", "ప్రింటింగ్ ఫైళ్లు",
      "When uploads are enabled, documents are kept in private storage for authorised staff and scheduled for deletion within 30 days. Contact the shop for help with your information or to request file deletion.",
      "అప్‌లోడ్‌లు అందుబాటులో ఉన్నప్పుడు పత్రాలు అధీకృత సిబ్బంది కోసం ప్రైవేట్ నిల్వలో ఉంచబడతాయి. వాటిని 30 రోజుల్లో తొలగించేలా షెడ్యూల్ చేస్తారు. సమాచారం లేదా ఫైల్ తొలగింపు కోసం దుకాణాన్ని సంప్రదించండి."]
  ],
  terms: [
    ["Orders and service requests", "ఆర్డర్లు మరియు సేవా అభ్యర్థనలు",
      "A submitted request is subject to store confirmation. The shop confirms pickup or delivery arrangements and the final charge for printing and other services before completing the request.",
      "పంపిన అభ్యర్థనను దుకాణం నిర్ధారించాలి. అభ్యర్థన పూర్తి చేసే ముందు తీసుకునే లేదా డెలివరీ వివరాలు, ప్రింటింగ్ మరియు ఇతర సేవల తుది ఛార్జీని దుకాణం నిర్ధారిస్తుంది."],
    ["In-store assistance", "దుకాణంలో సహాయం",
      "Bring the relevant documents or references when you visit. Keep passwords, one-time codes and payment credentials private.",
      "దుకాణానికి వచ్చినప్పుడు అవసరమైన పత్రాలు లేదా రిఫరెన్సులు తీసుకురండి. పాస్‌వర్డ్‌లు, ఓటీపీలు మరియు చెల్లింపు వివరాలను రహస్యంగా ఉంచండి."]
  ],
  refunds: [
    ["Pickup and delivery", "దుకాణం వద్ద తీసుకోవడం మరియు డెలివరీ",
      "Choose from the available methods at checkout. Delivery eligibility and timings are confirmed by the store. The checkout shows any delivery charge before you submit.",
      "చెక్‌అవుట్ వద్ద అందుబాటులో ఉన్న పద్ధతిని ఎంచుకోండి. డెలివరీ ప్రాంతం, సమయాన్ని దుకాణం నిర్ధారిస్తుంది. పంపే ముందు డెలివరీ ఛార్జీ కనిపిస్తుంది."],
    ["Order issues and refunds", "ఆర్డర్ సమస్యలు మరియు రీఫండ్‌లు",
      "Contact the store with your reference if an item is missing, incorrect or damaged. The shop can review the issue and explain the available resolution.",
      "వస్తువు రాకపోతే, తప్పుగా వస్తే లేదా పాడై ఉంటే మీ రిఫరెన్సుతో దుకాణాన్ని సంప్రదించండి. దుకాణం సమస్యను పరిశీలించి పరిష్కారాన్ని వివరిస్తుంది."]
  ]
} as const;

export function InformationPage({ section }: { section: "about" | "contact" | keyof typeof policies }) {
  const { lang, settings, t } = useStore();
  return <div className="wrap page-space">
    <Breadcrumb parts={[{ label: t(section) }]}/>
    {section === "contact" ? <><div className="page-heading"><h1>{t("contactStore")}</h1><p>{lang === "en" ? settings.name : settings.teluguName}</p></div><LocationDetails/></>
      : section === "about" ? <div className="prose-content"><h1>{t("about")}</h1><p>{t("aboutCopy")}</p><p>{t("tagline")}</p>
        <p><Link className="button primary" href="/contact">{t("contactStore")}</Link></p></div>
      : <article className="prose-content"><h1>{t(section)}</h1>{policies[section].map(([en, te, text, telugu]) =>
        <section key={en}><h2>{lang === "en" ? en : te}</h2><p>{lang === "en" ? text : telugu}</p></section>)}
        <p><Link className="view-link" href="/contact">{t("contactStore")}</Link></p></article>}
  </div>;
}

export function MissingPage() {
  const { t } = useStore();
  return <div className="wrap page-space"><div className="empty"><h1>{t("missing")}</h1><Link href="/" className="button primary">{t("home")}</Link></div></div>;
}
