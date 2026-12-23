import http from 'k6/http';
import { check, group, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:3005';

export const options = {
  stages: [
    { duration: '5m', target: 2000 },  // Ramp up 0 -> 2,000 VUs over 5 min
    { duration: '50m', target: 2000 }, // Hold 2,000 VUs steady for 50 min (soak)
    { duration: '5m', target: 0 },     // Ramp down 2,000 -> 0 VUs over 5 min (total = 1h)
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1000'],
  },
  discardResponseBodies: false,
  noConnectionReuse: false, // Enable HTTP keep-alive to prevent ephemeral port exhaustion
};

const JSON_HEADERS = { 'Content-Type': 'application/json' };

const PHYSIO_MCQ_PAYLOAD = JSON.stringify({
  material:
    'Supraspinatus originates from the supraspinous fossa and inserts on the greater tubercle of the humerus. Innervated by the suprascapular nerve (C5-C6), it initiates 0-15 degrees of abduction. Special tests include Empty Can (Jobe) and Hawkins-Kennedy.',
  count: 5,
  level: 'medium',
  systemName: 'Shoulder / Rotator Cuff',
});

const PHYSIO_TUTOR_PAYLOAD = JSON.stringify({
  material:
    'The anterior cruciate ligament (ACL) prevents anterior translation of the tibia relative to the femur. Lachman test is the most sensitive special test.',
  question: 'Which special test is most sensitive for ACL rupture?',
  mode: 'first_principles',
});

export function setup() {
  // Verify server is up and LOAD_TEST_MOCK=true is active before starting 2,000 VUs
  const healthRes = http.get(`${BASE_URL}/api/health`);
  check(healthRes, {
    'setup: health 200': (r) => r.status === 200,
    'setup: loadTestMock enabled': (r) => {
      try {
        return JSON.parse(r.body).loadTestMock === true;
      } catch {
        return false;
      }
    },
  });

  // Discover built lazy-loaded physio chunk URL from index HTML if present
  return { baseUrl: BASE_URL };
}

export default function (data) {
  const baseUrl = data.baseUrl || BASE_URL;

  group('1. App Shell & Health', () => {
    const resHome = http.get(`${baseUrl}/`, { tags: { name: 'GET /' } });
    check(resHome, {
      'home 200': (r) => r.status === 200,
    });

    const resHealth = http.get(`${baseUrl}/api/health`, { tags: { name: 'GET /api/health' } });
    check(resHealth, {
      'health 200': (r) => r.status === 200,
    });
  });

  group('2. Static Physio & Anatomy JSON Datasets', () => {
    const rand = Math.random();
    if (rand < 0.5) {
      const resSys = http.get(`${baseUrl}/data/systems.json`, { tags: { name: 'GET /data/systems.json' } });
      check(resSys, { 'systems.json 200': (r) => r.status === 200 });
    } else {
      const resLex = http.get(`${baseUrl}/data/lexicon.json`, { tags: { name: 'GET /data/lexicon.json' } });
      check(resLex, { 'lexicon.json 200': (r) => r.status === 200 });
    }
  });

  group('3. Mocked Physio MCQ & API Endpoints', () => {
    const resMcq = http.post(`${baseUrl}/api/gemini/mcq`, PHYSIO_MCQ_PAYLOAD, {
      headers: JSON_HEADERS,
      tags: { name: 'POST /api/gemini/mcq' },
    });
    check(resMcq, {
      'mcq 200': (r) => r.status === 200,
      'mcq returns 5 questions': (r) => {
        try {
          const parsed = JSON.parse(r.body);
          return Array.isArray(parsed.questions) && parsed.questions.length === 5 && parsed.mock === true;
        } catch {
          return false;
        }
      },
    });

    const roll = Math.random();
    if (roll < 0.35) {
      const resTutor = http.post(`${baseUrl}/api/gemini/tutor`, PHYSIO_TUTOR_PAYLOAD, {
        headers: JSON_HEADERS,
        tags: { name: 'POST /api/gemini/tutor' },
      });
      check(resTutor, { 'tutor 200': (r) => r.status === 200 });
    } else if (roll < 0.65) {
      const resSupa = http.get(`${baseUrl}/api/supabase/status`, {
        tags: { name: 'GET /api/supabase/status' },
      });
      check(resSupa, { 'supabase status 200': (r) => r.status === 200 });
    }
  });

  // Realistic student think time between actions (keeps 2,000 VUs representative)
  sleep(1 + Math.random() * 2);
}
