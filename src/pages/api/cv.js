import { buildCV, cvFactBank } from '../../lib/generateCV.js';

const LANGS = Object.keys(cvFactBank);

export default function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end();
  }

  const lang = LANGS.includes(req.query.lang) ? req.query.lang : 'en';
  const pdf = Buffer.from(buildCV(lang).output('arraybuffer'));

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="Brayan_Murcia_CV_${lang.toUpperCase()}.pdf"`);
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=86400');
  return res.status(200).send(pdf);
}
