import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRxNormUrl,
  buildDailyMedUrl,
  buildOpenFdaDrugUrl,
  buildClinicalTablesUrl,
  buildMyGeneUrl,
  buildOpenAlexUrl,
  buildDiseaseShUrl,
  reconstructOpenAlexAbstract,
  normalizeOpenAlexWorks,
  normalizeDrugReference,
  normalizeConditionsAndGenetics,
  normalizeEpidemiologySnapshot,
} from './clinicalFreeApis.ts';

test('URL builders encode parameters safely and handle country fallbacks', () => {
  assert.match(buildRxNormUrl('metformin hydrochloride'), /name=metformin%20hydrochloride/);
  assert.match(buildDailyMedUrl('amoxicillin', 3), /drug_name=amoxicillin&pagesize=3/);
  assert.match(buildOpenFdaDrugUrl('atorvastatin calcium'), /atorvastatin\+calcium/);
  assert.match(buildClinicalTablesUrl('type 2 diabetes'), /terms=type%202%20diabetes/);
  assert.match(buildMyGeneUrl('TP53'), /q=TP53.*species=human/);
  assert.match(buildOpenAlexUrl('cardiac valve'), /search=cardiac%20valve/);
  assert.equal(buildDiseaseShUrl(), 'https://disease.sh/v3/covid-19/all');
  assert.equal(buildDiseaseShUrl('Global'), 'https://disease.sh/v3/covid-19/all');
  assert.equal(buildDiseaseShUrl('India'), 'https://disease.sh/v3/covid-19/countries/India');
});

test('reconstructOpenAlexAbstract rebuilds ordered text from inverted index', () => {
  const inverted = {
    'Ventricular': [0],
    'preload': [1],
    'determines': [2],
    'sarcomere': [3],
    'length.': [4],
  };
  assert.equal(reconstructOpenAlexAbstract(inverted), 'Ventricular preload determines sarcomere length.');
  assert.equal(reconstructOpenAlexAbstract(null), '');
});

test('normalizeOpenAlexWorks maps valid scholarly works and filters entries without abstract', () => {
  const works = normalizeOpenAlexWorks({
    results: [
      {
        id: 'https://openalex.org/W12345',
        doi: 'https://doi.org/10.1000/test',
        display_name: 'Coronary Microvascular Dysfunction Study',
        publication_year: 2025,
        authorships: [{ author: { display_name: 'A. Patel' } }, { author: { display_name: 'B. Kim' } }],
        primary_location: {
          source: { display_name: 'Cardiology Research' },
          landing_page_url: 'https://example.org/paper',
        },
        open_access: { is_oa: true, oa_url: 'https://example.org/oa.pdf' },
        abstract_inverted_index: {
          'Coronary': [0],
          'microvascular': [1],
          'reserve': [2],
          'improves': [3],
          'myocardial': [4],
          'perfusion': [5],
          'during': [6],
          'hyperemia.': [7],
        },
      },
      {
        id: 'https://openalex.org/W99999',
        display_name: 'Empty Abstract Entry',
        abstract_inverted_index: {},
      },
    ],
  });

  assert.equal(works.length, 1);
  assert.equal(works[0].id, 'oa-W12345');
  assert.equal(works[0].doi, '10.1000/test');
  assert.equal(works[0].authorString, 'A. Patel, B. Kim');
  assert.equal(works[0].sourceBadge, 'Open Scholarly Index');
  assert.equal(works[0].isOpenAccess, true);
  assert.equal(works[0].fullTextUrl, 'https://example.org/oa.pdf');
});

test('normalizeDrugReference merges RxNorm, DailyMed, and OpenFDA fields cleanly', () => {
  const result = normalizeDrugReference(
    'metformin',
    {
      drugGroup: {
        conceptGroup: [
          {
            tty: 'SCD',
            conceptProperties: [{ rxcui: '861007', name: 'metformin hydrochloride 500 MG Oral Tablet', tty: 'SCD' }],
          },
        ],
      },
    },
    {
      data: [
        {
          setid: 'spl-set-1',
          title: 'METFORMIN HYDROCHLORIDE TABLET',
          published_date: 'Nov 13, 2026',
          spl_version: 2,
        },
      ],
    },
    {
      results: [
        {
          openfda: {
            generic_name: ['METFORMIN HYDROCHLORIDE'],
            brand_name: ['GLUCOPHAGE'],
            pharm_class_epc: ['Biguanide [EPC]'],
            route: ['ORAL'],
            rxcui: ['861007'],
          },
          indications_and_usage: ['Indicated as an adjunct to diet and exercise to improve glycemic control.'],
          dosage_and_administration: ['Starting dose 500 mg orally twice daily with meals.'],
          contraindications: ['Severe renal impairment (eGFR below 30 mL/min/1.73 m2).'],
          boxed_warning: ['WARNING: LACTIC ACIDOSIS.'],
          mechanism_of_action: ['Decreases hepatic glucose production and improves insulin sensitivity.'],
        },
      ],
    }
  );

  assert.equal(result.sourcesResponded, 3);
  assert.equal(result.genericName, 'METFORMIN HYDROCHLORIDE');
  assert.deepEqual(result.brandNames, ['GLUCOPHAGE']);
  assert.equal(result.concepts[0].rxcui, '861007');
  assert.equal(result.packageLabels[0].setId, 'spl-set-1');
  assert.match(result.boxedWarning, /LACTIC ACIDOSIS/);
  assert.match(result.tutorStudyNote, /METFORMIN HYDROCHLORIDE/);
});

test('normalizeConditionsAndGenetics decodes ClinicalTables ICD-10, MyGene, and RCSB PDB structures', () => {
  const normalized = normalizeConditionsAndGenetics(
    'BRCA1',
    [
      2,
      ['101', '102'],
      {
        primary_name: ['Hereditary breast and ovarian cancer syndrome', 'Diabetes mellitus'],
        icd10cm_codes: ['Z15.01', 'E11.9'],
        synonyms: [['HBOC'], ['T2DM', 'NIDDM']],
      },
    ],
    {
      hits: [
        {
          _id: '672',
          symbol: 'BRCA1',
          name: 'BRCA1 DNA repair associated',
          entrezgene: '672',
          type_of_gene: 'protein-coding',
          genomic_pos: { chr: '17' },
          summary: 'Maintains genomic stability via homologous recombination.',
        },
      ],
    },
    {
      result_set: [{ identifier: '1TUP', score: 0.984 }],
    }
  );

  assert.equal(normalized.sourcesResponded, 3);
  assert.equal(normalized.conditions[0].icd10Codes[0], 'Z15.01');
  assert.equal(normalized.genes[0].symbol, 'BRCA1');
  assert.equal(normalized.genes[0].chromosome, 'Chr 17');
  assert.equal(normalized.proteinStructures[0].pdbId, '1TUP');
  assert.match(normalized.tutorStudyNote, /BRCA1/);
});

test('normalizeEpidemiologySnapshot formats global and country payloads', () => {
  const snapshot = normalizeEpidemiologySnapshot('Global', {
    updated: 1700000000000,
    cases: 700000000,
    deaths: 7000000,
    recovered: 675000000,
    active: 18000000,
    population: 8000000000,
  });
  assert.equal(snapshot.scopeLabel, 'Global Surveillance');
  assert.equal(snapshot.cases, 700000000);
  assert.equal(snapshot.countryCode, null);
});
