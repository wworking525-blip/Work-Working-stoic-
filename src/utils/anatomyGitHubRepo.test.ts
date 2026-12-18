import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractDefinitionSections,
  extractFeneisCode,
  extractWikipediaSlug,
  findRelatedZAnatomyStructures,
  matchClinicalOntology,
  normalizeOlsOntologyResponse,
} from './anatomyGitHubRepo.ts';

test('extractDefinitionSections parses MediaWiki subsections, Feneis code, and Wikipedia link', () => {
  const raw =
    '== Structure == The left ventricle forms the apex of the heart. ' +
    '=== Blood supply === Supplied primarily by the LAD and LCx branches of the left coronary artery. ' +
    '== Clinical significance == Anterior myocardial infarction threatens systolic pump output. ' +
    'Feneis 188.02 https://en.wikipedia.org/wiki/Left_ventricle';

  const parsed = extractDefinitionSections(raw);
  assert.equal(parsed.feneisCode, 'Feneis 188.02');
  assert.equal(parsed.wikipediaUrl, 'https://en.wikipedia.org/wiki/Left_ventricle');
  assert.equal(extractWikipediaSlug(parsed.wikipediaUrl), 'Left_ventricle');
  assert.ok(parsed.sections.length >= 3);
  assert.equal(parsed.sections[0].heading, 'Structure');
  assert.ok(parsed.extractedBloodSupply?.includes('LAD'));
  assert.ok(parsed.extractedClinical?.includes('myocardial infarction'));
  assert.ok(parsed.summary.startsWith('Structure: The left ventricle'));
});

test('extractFeneisCode extracts standard Feneis nomenclature references', () => {
  assert.equal(extractFeneisCode('Text referencing Feneis 124.15a end'), 'Feneis 124.15a');
  assert.equal(extractFeneisCode('No Feneis code present'), undefined);
});

test('matchClinicalOntology resolves comprehensive dossiers across major anatomical systems', () => {
  const cardiac = matchClinicalOntology('Left ventricle', 'cardiovascular');
  assert.ok(cardiac);
  assert.equal(cardiac?.uberonHint, 'UBERON:0000948');
  assert.ok(cardiac?.innervation.includes('T1–T4'));

  const muscular = matchClinicalOntology('Supraspinatus muscle (L)', 'muscular');
  assert.ok(muscular);
  assert.ok(muscular?.highYieldPearl.includes('SITS'));

  const deltoids = matchClinicalOntology('Deltoids · anterior Deltoideus', 'muscular');
  assert.ok(deltoids);
  assert.ok(deltoids?.innervation.includes('Brachial plexus'));

  const hamstrings = matchClinicalOntology('Hamstrings Biceps femoris', 'muscular');
  assert.ok(hamstrings);
  assert.ok(hamstrings?.attachments.includes('ischial tuberosity'));

  const skeletal = matchClinicalOntology('Frontal bone', 'skeletal');
  assert.ok(skeletal);
  assert.equal(skeletal?.fmaHint, 'FMA:5018');

  const neuro = matchClinicalOntology('Brachial plexus', 'nervous');
  assert.ok(neuro);
  assert.ok(neuro?.commonPathology.includes('carpal tunnel'));

  const pelvic = matchClinicalOntology('Uterus', 'reproductive');
  assert.ok(pelvic);
  assert.ok(pelvic?.attachments.includes('uterosacral'));
});

test('findRelatedZAnatomyStructures surfaces same-system and cross-system anatomical relatives', () => {
  const systemsMap: Record<string, string[]> = {
    nervous: ['Radial nerve.l', 'Superficial branch of radial nerve.l', 'Median nerve.l'],
    cardiovascular: ['Radial artery.l', 'Radial veins.l'],
    skeletal: ['Radius.l', 'Ulna.l'],
  };
  const cleanFn = (s: string) =>
    s
      .replace(/\.l$/i, ' (Left)')
      .replace(/\.r$/i, ' (Right)');

  const related = findRelatedZAnatomyStructures('Radial nerve.l', 'nervous', systemsMap, cleanFn, 5);
  assert.ok(related.length >= 3);
  assert.ok(related.some((r) => r.displayName.includes('Superficial branch of radial nerve')));
  assert.ok(related.some((r) => r.displayName.includes('Radial artery')));
  assert.ok(related.some((r) => r.relation.startsWith('Related (cardiovascular)')));
});

test('normalizeOlsOntologyResponse parses EBI OLS4 Uberon and FMA payloads cleanly', () => {
  const payload = {
    response: {
      docs: [
        {
          obo_id: 'UBERON:0001482',
          short_form: 'UBERON_0001482',
          ontology_name: 'uberon',
          description: ['Skeletal muscle of the pectoral girdle stabilizing the shoulder joint.'],
        },
        {
          obo_id: 'FMA:37370',
          short_form: 'FMA_37370',
          ontology_name: 'fma',
          description: ['Muscle group of shoulder girdle'],
        },
      ],
    },
  };

  const normalized = normalizeOlsOntologyResponse(payload);
  assert.equal(normalized.uberonId, 'UBERON:0001482');
  assert.equal(normalized.fmaId, 'FMA:37370');
  assert.ok(normalized.ontologyDescription?.includes('pectoral girdle'));

  assert.deepEqual(normalizeOlsOntologyResponse(null), {});
  assert.deepEqual(normalizeOlsOntologyResponse({ response: { docs: [] } }), {});
});
