// Automated Backend Endpoint Verification Script
const BASE_URL = 'http://127.0.0.1:3000';

async function runTests() {
  const results = [];
  let totalTests = 0;
  let passedTests = 0;

  function assert(condition, testName, details = '') {
    totalTests++;
    if (condition) {
      passedTests++;
      results.push({ name: testName, status: 'PASS', details });
      console.log(`[PASS] ${testName}`);
    } else {
      results.push({ name: testName, status: 'FAIL', details });
      console.error(`[FAIL] ${testName}: ${details}`);
    }
  }

  console.log('=== STARTING BACKEND HTTP & API ROUTE VERIFICATION ===\n');

  // Test 1: GET /api/z-anatomy/files
  try {
    const res = await fetch(`${BASE_URL}/api/z-anatomy/files`);
    const status = res.status;
    assert(status === 200, 'GET /api/z-anatomy/files HTTP 200 OK', `Status: ${status}`);

    const json = await res.json();
    assert(json.localDriveConnected === true, 'GET /api/z-anatomy/files localDriveConnected === true', `Got: ${json.localDriveConnected}`);
    assert(!('localDrivePath' in json) && json.localDrivePath === undefined, 'GET /api/z-anatomy/files does NOT leak localDrivePath', `Got: ${json.localDrivePath}`);
    assert(Array.isArray(json.files) && json.files.length === 8, 'GET /api/z-anatomy/files lists all 8 files', `Got ${json.files?.length} files`);
    assert(Array.isArray(json.files) && json.files.every(f => !('localPath' in f)), 'GET /api/z-anatomy/files entries do NOT leak localPath', 'Found localPath on one or more file entries');

    const expectedFiles = [
      'Startup.blend',
      'TA2.csv',
      'CheatSheet.png',
      'Anatomy-shortcuts.py',
      'Z-Biomechanics.7z',
      'Z-Anatomy.zip',
      'Readme.md',
      'License.txt'
    ];
    const returnedFileNames = json.files.map(f => f.name);
    const allFilesPresent = expectedFiles.every(name => returnedFileNames.includes(name));
    assert(allFilesPresent, 'GET /api/z-anatomy/files contains all 8 expected filenames', `Files: ${returnedFileNames.join(', ')}`);
  } catch (err) {
    assert(false, 'GET /api/z-anatomy/files fetch', err.message);
  }

  // Test 2: Static Route /models-of-human-anatomy/Readme.md
  try {
    const res = await fetch(`${BASE_URL}/models-of-human-anatomy/Readme.md`);
    const status = res.status;
    const contentType = res.headers.get('content-type') || '';
    const contentLength = parseInt(res.headers.get('content-length') || '0', 10);
    assert(status === 200, 'GET /models-of-human-anatomy/Readme.md HTTP 200 OK', `Status: ${status}`);
    assert(contentType.includes('text/markdown') || contentType.includes('text/plain'), 'GET /models-of-human-anatomy/Readme.md content-type', `Got: ${contentType}`);
    assert(contentLength > 1000, 'GET /models-of-human-anatomy/Readme.md size > 1KB', `Got: ${contentLength} bytes`);
  } catch (err) {
    assert(false, 'GET /models-of-human-anatomy/Readme.md fetch', err.message);
  }

  // Test 3: Static Route /models-of-human-anatomy/CheatSheet.png
  try {
    const res = await fetch(`${BASE_URL}/models-of-human-anatomy/CheatSheet.png`);
    const status = res.status;
    const contentType = res.headers.get('content-type') || '';
    const contentLength = parseInt(res.headers.get('content-length') || '0', 10);
    assert(status === 200, 'GET /models-of-human-anatomy/CheatSheet.png HTTP 200 OK', `Status: ${status}`);
    assert(contentType.includes('image/png'), 'GET /models-of-human-anatomy/CheatSheet.png content-type image/png', `Got: ${contentType}`);
    assert(contentLength > 200000, 'GET /models-of-human-anatomy/CheatSheet.png size > 200KB', `Got: ${contentLength} bytes (~282KB)`);
  } catch (err) {
    assert(false, 'GET /models-of-human-anatomy/CheatSheet.png fetch', err.message);
  }

  // Test 4: Static Route /models-of-human-anatomy/TA2.csv
  try {
    const res = await fetch(`${BASE_URL}/models-of-human-anatomy/TA2.csv`);
    const status = res.status;
    const contentType = res.headers.get('content-type') || '';
    const contentLength = parseInt(res.headers.get('content-length') || '0', 10);
    assert(status === 200, 'GET /models-of-human-anatomy/TA2.csv HTTP 200 OK', `Status: ${status}`);
    assert(contentType.includes('text/csv') || contentType.includes('text/plain'), 'GET /models-of-human-anatomy/TA2.csv content-type', `Got: ${contentType}`);
    assert(contentLength > 1000000, 'GET /models-of-human-anatomy/TA2.csv size > 1MB', `Got: ${contentLength} bytes (~1.51MB)`);
  } catch (err) {
    assert(false, 'GET /models-of-human-anatomy/TA2.csv fetch', err.message);
  }

  // Test 5: HEAD /models-of-human-anatomy/Z-Anatomy/Startup.blend
  try {
    const res = await fetch(`${BASE_URL}/models-of-human-anatomy/Z-Anatomy/Startup.blend`, { method: 'HEAD' });
    const status = res.status;
    const contentLength = parseInt(res.headers.get('content-length') || '0', 10);
    const contentType = res.headers.get('content-type') || '';
    assert(status === 200, 'HEAD /models-of-human-anatomy/Z-Anatomy/Startup.blend HTTP 200 OK', `Status: ${status}`);
    assert(contentLength > 300 * 1000 * 1000, 'HEAD /models-of-human-anatomy/Z-Anatomy/Startup.blend Content-Length > 300MB', `Got: ${contentLength} bytes (${(contentLength / (1000*1000)).toFixed(2)} MB decimal, ${(contentLength / (1024*1024)).toFixed(2)} MiB)`);
    assert(contentType.includes('application/octet-stream'), 'HEAD /models-of-human-anatomy/Z-Anatomy/Startup.blend content-type octet-stream', `Got: ${contentType}`);
  } catch (err) {
    assert(false, 'HEAD /models-of-human-anatomy/Z-Anatomy/Startup.blend fetch', err.message);
  }

  // Test 6: GET /api/supabase/status
  try {
    const res = await fetch(`${BASE_URL}/api/supabase/status`);
    const status = res.status;
    assert(status === 200, 'GET /api/supabase/status HTTP 200 OK', `Status: ${status}`);
    const json = await res.json();
    assert(json.status === 'ok', 'GET /api/supabase/status status === "ok"', `Got: ${json.status}`);
    assert(typeof json.provider === 'string' && json.provider.includes('Supabase'), 'GET /api/supabase/status provider contains "Supabase"', `Got: ${json.provider}`);
    assert(typeof json.notesCount === 'number', 'GET /api/supabase/status notesCount is number', `Got: ${json.notesCount}`);
  } catch (err) {
    assert(false, 'GET /api/supabase/status fetch', err.message);
  }

  // Test 7: GET /api/health
  try {
    const res = await fetch(`${BASE_URL}/api/health`);
    assert(res.status === 200, 'GET /api/health HTTP 200 OK', `Status: ${res.status}`);
  } catch (err) {
    assert(false, 'GET /api/health fetch', err.message);
  }

  // Test 8: GET /api/supabase/notes (unauthenticated -> 401)
  try {
    const res = await fetch(`${BASE_URL}/api/supabase/notes`);
    assert(res.status === 401, 'GET /api/supabase/notes without Authorization returns HTTP 401', `Status: ${res.status}`);
  } catch (err) {
    assert(false, 'GET /api/supabase/notes fetch', err.message);
  }

  console.log(`\n========================================`);
  console.log(`TOTAL TESTS: ${totalTests}`);
  console.log(`PASSED: ${passedTests}`);
  console.log(`FAILED: ${totalTests - passedTests}`);
  console.log(`SUCCESS RATE: ${((passedTests / totalTests) * 100).toFixed(1)}%`);
  console.log(`========================================\n`);

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runTests();
