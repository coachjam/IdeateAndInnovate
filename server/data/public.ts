import "server-only";
import { getCountries, getCountryCallingCode } from "libphonenumber-js";
import type { Program } from "../../drizzle/schema";
import {
  getProgramById,
  getPublicProgramBundle,
  getSiteSettings,
  listCommunityLinks,
  listPrograms,
} from "../db";
import {
  REGISTRATION_CLOSED_MESSAGE,
  registrationState,
  resolveCommunity,
  toPublicProgram,
} from "../programs";

export type PublicProgramItem = Omit<
  Program,
  "createdBy" | "updatedBy" | "whatsappLinkOverride" | "telegramLinkOverride"
> & {
  registrationOpen: boolean;
};

export async function getPublicHomeData() {
  const [settings, rows, links] = await Promise.all([
    getSiteSettings(),
    listPrograms({ publishedOnly: true }),
    listCommunityLinks({ activeOnly: true }),
  ]);

  const programs: PublicProgramItem[] = rows.map(p => ({
    ...toPublicProgram(p),
    registrationOpen: registrationState(p).open,
  }));

  const featuredRow = settings?.featuredProgramId
    ? await getProgramById(settings.featuredProgramId, { publishedOnly: true })
    : null;

  const featuredProgram = featuredRow
    ? { ...toPublicProgram(featuredRow), registrationOpen: registrationState(featuredRow).open }
    : null;

  return {
    settings: {
      heroHeadline: settings?.heroHeadline ?? null,
      heroSubheadline: settings?.heroSubheadline ?? null,
      aboutShortText: settings?.aboutShortText ?? null,
      featuredProgram,
    },
    programs,
    communityLinks: links.map(({ key, label, platform, url, description }) => ({
      key,
      label,
      platform,
      url,
      description,
    })),
  };
}

export async function getPublicProgramsListData() {
  const [settings, rows] = await Promise.all([
    getSiteSettings(),
    listPrograms({ publishedOnly: true }),
  ]);

  const programs: PublicProgramItem[] = rows.map(p => ({
    ...toPublicProgram(p),
    registrationOpen: registrationState(p).open,
  }));

  const featuredRow = settings?.featuredProgramId
    ? await getProgramById(settings.featuredProgramId, { publishedOnly: true })
    : null;

  return {
    programs,
    featuredProgram: featuredRow
      ? { ...toPublicProgram(featuredRow), registrationOpen: registrationState(featuredRow).open }
      : null,
  };
}

export async function getPublicProgramDetailData(slug: string) {
  const bundle = await getPublicProgramBundle(slug);
  if (!bundle) return null;

  const { program, webinar, speakers, links } = bundle;
  const gate = registrationState(program);

  return {
    rawProgram: program,
    program: {
      ...toPublicProgram(program),
      registrationOpen: gate.open,
      registrationClosedMessage: gate.open ? null : REGISTRATION_CLOSED_MESSAGE[gate.reason],
    },
    webinar: webinar
      ? {
          subtitle: webinar.subtitle,
          highlights: webinar.highlights,
          joinLink: program.status === "ONGOING" ? webinar.joinLink : null,
          recordingUrl: program.status === "COMPLETED" ? webinar.recordingUrl : null,
        }
      : null,
    speakers: speakers
      .filter(x => x.speaker)
      .map(x => ({
        topic: x.topic,
        displayOrder: x.displayOrder,
        ...x.speaker!,
      })),
    community: resolveCommunity(program, links),
  };
}

const tailoredLevels: Record<string, string[]> = {
  Nigeria: ["JSS 1", "JSS 2", "JSS 3", "SS 1", "SS 2", "SS 3", "University / undergraduate", "Graduate / postgraduate"],
  Ghana: ["Basic 7", "Basic 8", "Basic 9", "SHS 1", "SHS 2", "SHS 3", "University / undergraduate", "Graduate / postgraduate"],
  "United Kingdom": ["Year 7", "Year 8", "Year 9", "Year 10", "Year 11", "Sixth Form", "University / undergraduate", "Graduate / postgraduate"],
  "United States": ["Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12", "University / undergraduate", "Graduate / postgraduate"],
};
const genericLevels = ["Middle school", "High school", "University / undergraduate", "Graduate / postgraduate", "Apprentice / vocational", "Other"];
const displayNames = new Intl.DisplayNames(["en"], { type: "region" });
const flagFor = (code: string) => code.replace(/./g, char => String.fromCodePoint(char.charCodeAt(0) + 127397));

const cachedCountries = getCountries()
  .map(code => ({
    name: displayNames.of(code) || code,
    isoCode: code,
    code: `+${getCountryCallingCode(code)}`,
    flag: flagFor(code),
  }))
  .filter((country, index, list) => list.findIndex(item => item.name === country.name && item.code === country.code) === index)
  .sort((a, b) => a.name.localeCompare(b.name));

export async function getRegisterPageData() {
  const rows = await listPrograms({ publishedOnly: true });
  const programs: PublicProgramItem[] = rows.map(p => ({
    ...toPublicProgram(p),
    registrationOpen: registrationState(p).open,
  }));

  return {
    programs,
    countries: cachedCountries,
    defaultLevels: tailoredLevels["Nigeria"] ?? genericLevels,
  };
}

export async function getSitemapProgramsData() {
  const rows = await listPrograms({ publishedOnly: true });
  return rows.map(p => ({
    slug: p.slug,
    updatedAt: p.updatedAt,
  }));
}
