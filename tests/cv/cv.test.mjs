import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../../src/pages/api/cv.js';

const call = (method, query = {}) => {
  const res = {
    headers: {},
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    status(code) {
      this.code = code;
      return this;
    },
    send(body) {
      this.body = body;
    },
    end() {},
  };
  handler({ method, query }, res);
  return res;
};

test('serves the CV as a PDF in the requested language', () => {
  for (const lang of ['en', 'es']) {
    const res = call('GET', { lang });
    assert.equal(res.code, 200);
    assert.equal(res.headers['content-type'], 'application/pdf');
    assert.match(res.headers['content-disposition'], new RegExp(`Brayan_Murcia_CV_${lang.toUpperCase()}\\.pdf`));
    assert.equal(res.body.subarray(0, 5).toString(), '%PDF-');
  }
});

test('falls back to English for an unknown language', () => {
  for (const lang of [undefined, 'fr', '"\r\nX: 1', ['es', 'en'], '__proto__']) {
    const res = call('GET', { lang });
    assert.equal(res.code, 200);
    assert.equal(res.headers['content-disposition'], 'inline; filename="Brayan_Murcia_CV_EN.pdf"');
  }
});

test('rejects methods other than GET and HEAD', () => {
  const rejected = call('POST');
  assert.equal(rejected.code, 405);
  assert.equal(rejected.headers.allow, 'GET, HEAD');
  assert.equal(call('HEAD').code, 200);
});
