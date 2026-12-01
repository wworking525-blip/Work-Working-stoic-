export interface LiteratureArticle {
  id: string;
  pmid: string | null;
  doi: string | null;
  title: string;
  authorString: string;
  journalTitle: string;
  pubYear: string;
  abstractText: string;
  isOpenAccess: boolean;
  fullTextUrl: string | null;
  sourceBadge: string;
}

export interface DrugConceptItem {
  rxcui: string;
  name: string;
  termType: string;
}

export interface DrugPackageLabelItem {
  setId: string;
  title: string;
  publishedDate: string;
  version: number | null;
}

export interface ClinicalDrugResult {
  query: string;
  genericName: string;
  brandNames: string[];
  pharmacologicClasses: string[];
  routes: string[];
  rxcuis: string[];
  concepts: DrugConceptItem[];
  packageLabels: DrugPackageLabelItem[];
  indications: string;
  dosage: string;
  contraindications: string;
  boxedWarning: string;
  warnings: string;
  adverseReactions: string;
  mechanismOfAction: string;
  tutorStudyNote: string;
  sourcesResponded: number;
}

export interface ClinicalConditionItem {
  id: string;
  primaryName: string;
  icd10Codes: string[];
  synonyms: string[];
}

export interface GeneTargetItem {
  id: string;
  symbol: string;
  name: string;
  entrezGene: string;
  chromosome: string;
  typeOfGene: string;
  summary: string;
}

export interface ProteinStructureItem {
  pdbId: string;
  score: number;
  structureUrl: string;
}

export interface ClinicalGeneticsResult {
  query: string;
  conditions: ClinicalConditionItem[];
  genes: GeneTargetItem[];
  proteinStructures: ProteinStructureItem[];
  tutorStudyNote: string;
  sourcesResponded: number;
}

export interface EpidemiologySnapshot {
  scopeLabel: string;
  countryCode: string | null;
  cases: number;
  todayCases: number;
  deaths: number;
  todayDeaths: number;
  recovered: number;
  active: number;
  critical: number;
  casesPerOneMillion: number;
  deathsPerOneMillion: number;
  tests: number;
  population: number;
  updatedAtIso: string;
}

export function cleanClinicalText(raw: unknown, maxLen = 950): string {
  if (typeof raw !== 'string') {
    if (Array.isArray(raw) && raw.length > 0 && typeof raw[0] === 'string') {
      raw = raw.join(' ');
    } else {
      return '';
    }
  }
  const normalized = String(raw)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return '';
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 3).trim()}...`;
}

export function buildRxNormUrl(drugName: string): string {
  const clean = encodeURIComponent(drugName.trim());
  return `https://rxnav.nlm.nih.gov/REST/drugs.json?name=${clean}`;
}

export function buildDailyMedUrl(drugName: string, pageSize = 5): string {
  const clean = encodeURIComponent(drugName.trim());
  return `https://dailymed.nlm.nih.gov/dailymed/services/v2/spls.json?drug_name=${clean}&pagesize=${pageSize}`;
}

export function buildOpenFdaDrugUrl(drugName: string, limit = 5): string {
  const safeTerm = drugName
    .trim()
    .replace(/["\\]/g, '')
    .replace(/\s+/g, '+');
  return `https://api.fda.gov/drug/label.json?search=openfda.generic_name:${safeTerm}+OR+openfda.brand_name:${safeTerm}&limit=${limit}`;
}

export function buildClinicalTablesUrl(query: string, maxList = 8): string {
  const clean = encodeURIComponent(query.trim());
  return `https://clinicaltables.nlm.nih.gov/api/conditions/v3/search?terms=${clean}&maxList=${maxList}&ef=primary_name,icd10cm_codes,synonyms`;
}

export function buildMyGeneUrl(query: string, size = 5): string {
  const clean = encodeURIComponent(query.trim());
  return `https://mygene.info/v3/query?q=${clean}&fields=symbol,name,summary,entrezgene,type_of_gene,genomic_pos&species=human&size=${size}`;
}

export function buildOpenAlexUrl(query: string, page = 1, pageSize = 8): string {
  const clean = encodeURIComponent(query.trim());
  return `https://api.openalex.org/works?search=${clean}&filter=has_abstract:true&page=${page}&per-page=${pageSize}`;
}

export function buildDiseaseShUrl(country?: string): string {
  const clean = (country || '').trim();
  if (!clean || clean.toLowerCase() === 'global' || clean.toLowerCase() === 'world') {
    return 'https://disease.sh/v3/covid-19/all';
  }
  return `https://disease.sh/v3/covid-19/countries/${encodeURIComponent(clean)}`;
}

export function reconstructOpenAlexAbstract(
  invertedIndex: Record<string, number[]> | null | undefined,
  maxLen = 1400
): string {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const wordsByPos: Array<{ pos: number; word: string }> = [];

  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (typeof pos === 'number' && Number.isFinite(pos) && pos >= 0) {
        wordsByPos.push({ pos, word });
      }
    }
  }

  if (wordsByPos.length === 0) return '';
  wordsByPos.sort((a, b) => a.pos - b.pos);
  const text = wordsByPos.map((item) => item.word).join(' ').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 3).trim()}...`;
}

export function normalizeOpenAlexWorks(payload: any): LiteratureArticle[] {
  const rawList = Array.isArray(payload?.results) ? payload.results : [];
  return rawList
    .map((work: any, index: number): LiteratureArticle | null => {
      const title = cleanClinicalText(work?.display_name || work?.title || '', 300);
      const abstractText = reconstructOpenAlexAbstract(work?.abstract_inverted_index);
      if (!title || abstractText.length < 30) return null;

      const authorships = Array.isArray(work?.authorships) ? work.authorships : [];
      const authorNames = authorships
        .slice(0, 4)
        .map((a: any) => a?.author?.display_name)
        .filter((n: unknown): n is string => typeof n === 'string' && n.trim().length > 0);
      const authorString =
        authorNames.length > 0
          ? `${authorNames.join(', ')}${authorships.length > 4 ? ', et al.' : ''}`
          : 'Clinical Investigators';

      const sourceName =
        work?.primary_location?.source?.display_name ||
        work?.primary_location?.raw_source_name ||
        'Open Scholarly Journal';

      const doiRaw = typeof work?.doi === 'string' ? work.doi.replace(/^https?:\/\/doi\.org\//i, '') : null;
      const landingUrl =
        work?.open_access?.oa_url ||
        work?.primary_location?.landing_page_url ||
        (doiRaw ? `https://doi.org/${doiRaw}` : work?.id || null);

      const idRaw = typeof work?.id === 'string' ? work.id.split('/').pop() : `oa-${index}`;

      return {
        id: `oa-${idRaw || index}`,
        pmid: work?.ids?.pmid ? String(work.ids.pmid).replace(/\D+/g, '') || null : null,
        doi: doiRaw,
        title,
        authorString,
        journalTitle: sourceName,
        pubYear: work?.publication_year ? String(work.publication_year) : '2024',
        abstractText,
        isOpenAccess: Boolean(work?.open_access?.is_oa),
        fullTextUrl: landingUrl,
        sourceBadge: 'Open Scholarly Index',
      };
    })
    .filter((item: LiteratureArticle | null): item is LiteratureArticle => item !== null);
}

export function normalizeDrugReference(
  query: string,
  rxnormJson: any,
  dailymedJson: any,
  openfdaJson: any
): ClinicalDrugResult {
  let sourcesResponded = 0;

  // 1. RxNorm normalized concepts
  const concepts: DrugConceptItem[] = [];
  const conceptGroups = Array.isArray(rxnormJson?.drugGroup?.conceptGroup)
    ? rxnormJson.drugGroup.conceptGroup
    : [];
  if (conceptGroups.length > 0) {
    sourcesResponded += 1;
  }

  const seenNames = new Set<string>();
  const rxcuiSet = new Set<string>();
  for (const group of conceptGroups) {
    const props = Array.isArray(group?.conceptProperties) ? group.conceptProperties : [];
    for (const prop of props) {
      const rxcui = String(prop?.rxcui || '').trim();
      const name = String(prop?.name || '').trim();
      const tty = String(prop?.tty || group?.tty || '').trim();
      if (rxcui) rxcuiSet.add(rxcui);
      if (name && !seenNames.has(name) && concepts.length < 10) {
        seenNames.add(name);
        concepts.push({ rxcui, name, termType: tty });
      }
    }
  }

  // 2. DailyMed SPL labeling records
  const packageLabels: DrugPackageLabelItem[] = [];
  const splData = Array.isArray(dailymedJson?.data) ? dailymedJson.data : [];
  if (splData.length > 0) {
    sourcesResponded += 1;
  }
  for (const spl of splData.slice(0, 6)) {
    if (!spl?.title) continue;
    packageLabels.push({
      setId: String(spl.setid || ''),
      title: String(spl.title).trim(),
      publishedDate: String(spl.published_date || ''),
      version: typeof spl.spl_version === 'number' ? spl.spl_version : null,
    });
  }

  // 3. OpenFDA structured product monograph (prefer closest single-ingredient generic match)
  const fdaResults = Array.isArray(openfdaJson?.results) ? openfdaJson.results : [];
  const normalizedQueryUpper = query.trim().toUpperCase();
  const fdaEntry =
    fdaResults.find((item: any) => {
      const generics: string[] = Array.isArray(item?.openfda?.generic_name)
        ? item.openfda.generic_name
        : [];
      return generics.some(
        (g) =>
          g.toUpperCase() === normalizedQueryUpper ||
          g.toUpperCase() === `${normalizedQueryUpper} HYDROCHLORIDE`
      );
    }) ||
    [...fdaResults].sort((a: any, b: any) => {
      const ga = String(a?.openfda?.generic_name?.[0] || '').length || 999;
      const gb = String(b?.openfda?.generic_name?.[0] || '').length || 999;
      return ga - gb;
    })[0] ||
    null;
  if (fdaEntry) {
    sourcesResponded += 1;
  }
  const fdaMeta = fdaEntry?.openfda || {};
  const genericNames: string[] = Array.isArray(fdaMeta.generic_name) ? fdaMeta.generic_name : [];
  const brandNames: string[] = Array.isArray(fdaMeta.brand_name) ? fdaMeta.brand_name.slice(0, 5) : [];
  const pharmClass: string[] = [
    ...(Array.isArray(fdaMeta.pharm_class_epc) ? fdaMeta.pharm_class_epc : []),
    ...(Array.isArray(fdaMeta.pharm_class_moa) ? fdaMeta.pharm_class_moa : []),
  ].slice(0, 6);
  const routes: string[] = Array.isArray(fdaMeta.route) ? fdaMeta.route.slice(0, 4) : [];
  if (Array.isArray(fdaMeta.rxcui)) {
    for (const c of fdaMeta.rxcui.slice(0, 6)) {
      rxcuiSet.add(String(c));
    }
  }

  const genericName = genericNames[0] || query.trim().toUpperCase();
  const indications = cleanClinicalText(fdaEntry?.indications_and_usage, 850);
  const dosage = cleanClinicalText(fdaEntry?.dosage_and_administration, 850);
  const contraindications = cleanClinicalText(fdaEntry?.contraindications, 700);
  const boxedWarning = cleanClinicalText(fdaEntry?.boxed_warning, 650);
  const warnings = cleanClinicalText(fdaEntry?.warnings_and_cautions || fdaEntry?.warnings, 700);
  const adverseReactions = cleanClinicalText(fdaEntry?.adverse_reactions, 700);
  const mechanismOfAction = cleanClinicalText(
    fdaEntry?.mechanism_of_action || fdaEntry?.clinical_pharmacology,
    750
  );

  const noteSections: string[] = [
    `Pharmacology Reference: ${genericName}`,
    pharmClass.length ? `Class: ${pharmClass.join('; ')}` : '',
    indications ? `Indications: ${indications}` : '',
    mechanismOfAction ? `Mechanism / Pharmacology: ${mechanismOfAction}` : '',
    dosage ? `Dosage & Administration: ${dosage}` : '',
    contraindications ? `Contraindications: ${contraindications}` : '',
    boxedWarning ? `Boxed Warning: ${boxedWarning}` : '',
    adverseReactions ? `Adverse Reactions: ${adverseReactions}` : '',
  ].filter(Boolean);

  return {
    query: query.trim(),
    genericName,
    brandNames,
    pharmacologicClasses: pharmClass,
    routes,
    rxcuis: Array.from(rxcuiSet).slice(0, 8),
    concepts,
    packageLabels,
    indications,
    dosage,
    contraindications,
    boxedWarning,
    warnings,
    adverseReactions,
    mechanismOfAction,
    tutorStudyNote: noteSections.join('\n\n'),
    sourcesResponded,
  };
}

export function normalizeConditionsAndGenetics(
  query: string,
  clinicalTablesJson: any,
  mygeneJson: any,
  rcsbJson: any
): ClinicalGeneticsResult {
  let sourcesResponded = 0;

  // 1. NLM Clinical Tables Conditions & ICD-10-CM codes
  const conditions: ClinicalConditionItem[] = [];
  if (Array.isArray(clinicalTablesJson) && Array.isArray(clinicalTablesJson[1])) {
    const ids = clinicalTablesJson[1] as string[];
    const extra = (clinicalTablesJson[2] || {}) as Record<string, any>;
    const names = Array.isArray(extra.primary_name) ? extra.primary_name : [];
    const icdCodes = Array.isArray(extra.icd10cm_codes) ? extra.icd10cm_codes : [];
    const synonymsList = Array.isArray(extra.synonyms) ? extra.synonyms : [];

    if (ids.length > 0) sourcesResponded += 1;

    for (let i = 0; i < ids.length; i += 1) {
      const primaryName = String(names[i] || '').trim();
      if (!primaryName) continue;
      const rawIcd = icdCodes[i];
      const icdList = Array.isArray(rawIcd)
        ? rawIcd.map((c) => String(c).trim()).filter(Boolean)
        : typeof rawIcd === 'string' && rawIcd.trim()
        ? rawIcd.split(',').map((c) => c.trim()).filter(Boolean)
        : [];
      const synList = Array.isArray(synonymsList[i])
        ? synonymsList[i].map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 5)
        : [];

      conditions.push({
        id: String(ids[i]),
        primaryName,
        icd10Codes: icdList,
        synonyms: synList,
      });
    }
  }

  // 2. MyGene Human Gene Annotations
  const genes: GeneTargetItem[] = [];
  const hits = Array.isArray(mygeneJson?.hits) ? mygeneJson.hits : [];
  if (hits.length > 0) sourcesResponded += 1;

  for (const hit of hits.slice(0, 5)) {
    const symbol = String(hit?.symbol || '').trim();
    const name = String(hit?.name || '').trim();
    if (!symbol && !name) continue;
    const pos = Array.isArray(hit?.genomic_pos) ? hit.genomic_pos[0] : hit?.genomic_pos;
    const chr = pos?.chr ? `Chr ${pos.chr}` : '';
    genes.push({
      id: String(hit?._id || symbol),
      symbol: symbol || 'Unknown',
      name: name || 'Human Gene Target',
      entrezGene: String(hit?.entrezgene || ''),
      chromosome: chr,
      typeOfGene: String(hit?.type_of_gene || ''),
      summary: cleanClinicalText(hit?.summary || '', 700),
    });
  }

  // 3. RCSB PDB 3D Protein Structures
  const proteinStructures: ProteinStructureItem[] = [];
  const resultSet = Array.isArray(rcsbJson?.result_set) ? rcsbJson.result_set : [];
  if (resultSet.length > 0) sourcesResponded += 1;
  for (const entry of resultSet.slice(0, 6)) {
    const pdbId = String(entry?.identifier || '').trim();
    if (!pdbId) continue;
    proteinStructures.push({
      pdbId,
      score: typeof entry?.score === 'number' ? Number(entry.score.toFixed(2)) : 1,
      structureUrl: `https://www.rcsb.org/structure/${encodeURIComponent(pdbId)}`,
    });
  }

  const noteParts: string[] = [`Clinical Condition & Molecular Query: ${query.trim()}`];
  if (conditions.length > 0) {
    noteParts.push(
      'Matched Clinical Conditions:\n' +
        conditions
          .slice(0, 4)
          .map(
            (c) =>
              `- ${c.primaryName}${c.icd10Codes.length ? ` (ICD-10-CM: ${c.icd10Codes.join(', ')})` : ''}`
          )
          .join('\n')
    );
  }
  if (genes.length > 0) {
    noteParts.push(
      'Associated Human Gene Targets:\n' +
        genes
          .slice(0, 3)
          .map(
            (g) =>
              `- ${g.symbol} (${g.name}${g.chromosome ? `, ${g.chromosome}` : ''}): ${g.summary || 'Human protein-coding locus.'}`
          )
          .join('\n')
    );
  }

  return {
    query: query.trim(),
    conditions,
    genes,
    proteinStructures,
    tutorStudyNote: noteParts.join('\n\n'),
    sourcesResponded,
  };
}

export function normalizeEpidemiologySnapshot(
  countryQuery: string | undefined,
  payload: any
): EpidemiologySnapshot {
  const isCountry = Boolean(payload?.country);
  const scopeLabel = isCountry ? String(payload.country) : 'Global Surveillance';
  const countryCode = isCountry ? String(payload?.countryInfo?.iso2 || '') || null : null;
  const updatedMs = typeof payload?.updated === 'number' ? payload.updated : Date.now();

  return {
    scopeLabel,
    countryCode,
    cases: Number(payload?.cases || 0),
    todayCases: Number(payload?.todayCases || 0),
    deaths: Number(payload?.deaths || 0),
    todayDeaths: Number(payload?.todayDeaths || 0),
    recovered: Number(payload?.recovered || 0),
    active: Number(payload?.active || 0),
    critical: Number(payload?.critical || 0),
    casesPerOneMillion: Number(payload?.casesPerOneMillion || 0),
    deathsPerOneMillion: Number(payload?.deathsPerOneMillion || 0),
    tests: Number(payload?.tests || 0),
    population: Number(payload?.population || 0),
    updatedAtIso: new Date(updatedMs).toISOString(),
  };
}
