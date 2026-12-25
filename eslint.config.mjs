import nextVitals from 'eslint-config-next/core-web-vitals';

const config = [
  { ignores: ['.next/**', 'out/**', 'public/**', 'next-env.d.ts'] },
  ...nextVitals,
  { rules: { 'react-hooks/set-state-in-effect': 'warn' } },
];

export default config;
