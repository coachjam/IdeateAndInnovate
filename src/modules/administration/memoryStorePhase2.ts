import type {
  IiCohort,
  IiCohortAnnouncement,
  IiCohortConfiguration,
  IiCohortFaq,
  IiCohortOrganisation,
  IiCohortPerson,
  IiOrganisation,
  IiPerson,
  IiSiteFaq,
  IiSiteSettings,
} from "../../shared/db/schema/ii";
import { getCanonicalEnv } from "../../shared/config/env";
import { DEFAULT_PAGE_SECTIONS } from "../../modules/cohorts/schemas";

export type Phase2MemorySlice = {
  cohorts: IiCohort[];
  cohortConfigurations: IiCohortConfiguration[];
  cohortAnnouncements: IiCohortAnnouncement[];
  cohortFaqs: IiCohortFaq[];
  people: IiPerson[];
  organisations: IiOrganisation[];
  cohortPeople: IiCohortPerson[];
  cohortOrganisations: IiCohortOrganisation[];
  siteSettings: IiSiteSettings;
  siteFaqs: IiSiteFaq[];
};

const COHORT_1_ID = "c1000000-0000-4000-8000-000000000001";
const SITE_SETTINGS_ID = "s1000000-0000-4000-8000-000000000001";

export function createSeededPhase2Memory(): Phase2MemorySlice {
  const now = new Date();
  const env = getCanonicalEnv();

  const cohort1: IiCohort = {
    id: COHORT_1_ID,
    slug: "1.0",
    title: "Ideate & Innovate 1.0",
    editionLabel: "Edition 1.0",
    theme: "Learn. Build. Innovate. — Balancing Human Creativity with Practical Technology",
    summary:
      "The inaugural edition of IDEATE & INNOVATE designed for students, beginners, and aspiring creators ready to explore ideas and build meaningful solutions.",
    description:
      "Ideate & Innovate 1.0 brings together learners, young builders, and speakers for hands-on exploration of ideas, practical technology skills, and collaborative problem-solving.\nTutorials and cohort updates are coordinated directly through email and official cohort channels without LMS barriers.",
    objectives: [
      "Help participants explore practical ideas and turn curiosity into real projects.",
      "Build foundational fluency across modern tools and creative problem-solving.",
      "Connect emerging innovators with peers, speakers, and the wider Aurelith ecosystem.",
    ],
    audience: [
      "Secondary school and university students exploring technology and innovation.",
      "Beginners seeking accessible, practical learning without rigid prerequisites.",
      "Aspiring developers, designers, and young creators.",
    ],
    eligibility: [
      "Open to learners with curiosity and commitment to attend scheduled sessions.",
      "No prior coding or technical background required.",
    ],
    deliveryMode: "Online & Hybrid Sessions",
    timezone: "Africa/Lagos",
    status: "upcoming",
    startsAt: null,
    endsAt: null,
    registrationOpensAt: null,
    registrationClosesAt: null,
    publishedAt: now,
    coverImageUrl: null,
    seoTitle: "Ideate & Innovate 1.0 — IDEATE & INNOVATE",
    seoDescription:
      "Inaugural edition of IDEATE & INNOVATE organised by Aurelith for learners, innovators, and aspiring creators.",
    createdBy: null,
    updatedBy: null,
    createdAt: now,
    updatedAt: now,
  };

  const config1: IiCohortConfiguration = {
    cohortId: COHORT_1_ID,
    registrationMode: "automatic",
    attendanceEnabled: false,
    attendancePolicy: { minimumCheckInsRequired: 1, allowSelfCheckIn: true },
    certificateIssuanceMode: "automatic",
    certificateReleaseAt: null,
    certificatePolicy: { requireRegistration: true, minimumAttendanceCount: 1 },
    dpEnabled: false,
    dpAccessPolicy: "open",
    galleryEnabled: false,
    partnershipEnabled: true,
    pageSections: DEFAULT_PAGE_SECTIONS,
    participantServices: {
      registrationEnabled: true,
      registrationLabel: "Register for Ideate & Innovate 1.0",
      attendanceVisible: true,
      dpVisible: true,
      certificateVisible: true,
      galleryVisible: true,
    },
    officialGroupLink: null,
    officialChannelLink: null,
    createdAt: now,
    updatedAt: now,
  };

  const siteSettings: IiSiteSettings = {
    id: SITE_SETTINGS_ID,
    featuredCohortId: COHORT_1_ID,
    heroHeadline: "Learn. Build. Innovate.",
    heroSubheadline:
      "Organised by Aurelith — a practical learning and innovation platform connecting learners, builders, and partners across cohorts.",
    aboutShortText:
      "IDEATE & INNOVATE (I&I) is a learning and innovation initiative by Aurelith created to help students, beginners, and builders imagine possibilities, experiment with tools, and build useful outcomes.",
    supportEmail: env.brevoSenderEmail || "",
    supportWhatsapp: "",
    aurelithWebsiteUrl: env.aurelithWebsiteUrl || "",
    aurelithSocialLinks: [],
    aurelianCommunityUrl: env.aurelianCommunityUrl || "",
    defaultMinimumContributionKobo: null,
    defaultCurrency: "NGN",
    updatedBy: null,
    updatedAt: now,
  };

  const siteFaqs: IiSiteFaq[] = [
    {
      id: "f1000000-0000-4000-8000-000000000001",
      question: "Do I need a student account or technical background to join?",
      answer:
        "No. IDEATE & INNOVATE is not a conventional LMS and does not require student logins or prior technical experience. Simply register for an open cohort and follow updates sent via email and official cohort channels.",
      category: "Participation",
      displayOrder: 0,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "f1000000-0000-4000-8000-000000000002",
      question: "How do participant registration and attendance work?",
      answer:
        "Each cohort defines its own registration flow and schedule. Once a cohort starts and attendance is enabled, registered participants can check in using session links or codes.",
      category: "Cohorts",
      displayOrder: 1,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "f1000000-0000-4000-8000-000000000003",
      question: "When are certificates and verification IDs available?",
      answer:
        "Certificates are released only after a cohort's configured release date and attendance eligibility checks are satisfied. Every issued certificate carries a unique verification ID.",
      category: "Certificates",
      displayOrder: 2,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "f1000000-0000-4000-8000-000000000004",
      question: "Does participating in I&I automatically grant Aurelian Community membership?",
      answer:
        "No. I&I introduces learners to the wider Aurelith ecosystem, while membership in the Aurelian Community is handled independently through external screening.",
      category: "Community",
      displayOrder: 3,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    cohorts: [cohort1],
    cohortConfigurations: [config1],
    cohortAnnouncements: [],
    cohortFaqs: [
      {
        id: "cf100000-0000-4000-8000-000000000001",
        cohortId: COHORT_1_ID,
        question: "How will learning sessions and updates be shared for Edition 1.0?",
        answer:
          "Registered participants receive acceptance notifications and official community links directly by email after registering.",
        displayOrder: 0,
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    people: [],
    organisations: [],
    cohortPeople: [],
    cohortOrganisations: [],
    siteSettings,
    siteFaqs,
  };
}
