import { motion } from 'framer-motion';
import { Mic } from 'lucide-react';
import s from './roulette.module.scss';

const COLORS = ['#ffc928', '#ff5436', '#25c2a0', '#ff9cc2', '#fff3dc', '#3f8cff'];
const RADIUS = 100;
const BULBS = 20;
const TURNS = 6;

const point = (degrees, radius) => {
  const angle = ((degrees - 90) * Math.PI) / 180;
  return `${(radius * Math.cos(angle)).toFixed(2)} ${(radius * Math.sin(angle)).toFixed(2)}`;
};

const slice = (from, to) =>
  `M0 0 L${point(from, RADIUS)} A${RADIUS} ${RADIUS} 0 ${to - from > 180 ? 1 : 0} 1 ${point(to, RADIUS)} Z`;

const colorAt = (index, total) =>
  COLORS[index === total - 1 && index % COLORS.length === 0 && total > 1 ? 2 : index % COLORS.length];

const TEXT_END = 87;
const TEXT_SPACE = 63;
const MAX_CHARS = 14;
const shorten = (name) => (name.length > MAX_CHARS ? `${name.slice(0, MAX_CHARS - 1).trim()}…` : name);
const withoutNotes = (name) => name.replace(/\s*[([].*$/, '') || name;

function labelsFor(entries) {
  const plain = entries.map((entry) => withoutNotes(entry.name));
  return entries.map((entry, i) => {
    const isRepeated = plain.filter((name) => name === plain[i]).length > 1;
    const note = entry.name.slice(plain[i].length).replace(/[()[\]]/g, '').trim();
    return shorten(isRepeated && note ? `${plain[i].slice(0, Math.max(4, MAX_CHARS - 2 - note.length)).trim()}… ${note}` : plain[i]);
  });
}
const sizeFor = (label, total) =>
  Math.min(12, Math.max(5.5, 26 - total * 1.1), TEXT_SPACE / (label.length * 0.6)).toFixed(1);

export default function Wheel({ entries, winnerId = null, spinKey = 'idle', spinMs = 0, idle = false }) {
  const total = entries.length;
  const labels = labelsFor(entries);
  const angle = 360 / Math.max(1, total);
  const index = entries.findIndex((entry) => entry.id === winnerId);
  const target = index >= 0 ? 360 * TURNS - (index + 0.5) * angle : 0;

  return (
    <div className={s.wheel} role="img" aria-label={winnerId ? 'La ruleta está girando' : `Ruleta con ${total} opciones`}>
      <svg viewBox="-118 -118 236 236">
        <circle r="114" className={s.rim} />
        {Array.from({ length: BULBS }, (_, i) => {
          const [cx, cy] = point((360 / BULBS) * i, 107.5).split(' ');
          return <circle key={i} cx={cx} cy={cy} r="2.6" className={i % 2 ? s.bulbOdd : s.bulb} />;
        })}
        <motion.g
          key={winnerId ? spinKey : 'idle'}
          className={idle && !winnerId ? s.drift : undefined}
          initial={{ rotate: 0 }}
          animate={{ rotate: target }}
          transition={{ duration: winnerId ? spinMs / 1000 : 0, ease: [0.1, 0.65, 0.08, 1] }}
          style={{ originX: '0px', originY: '0px', transformBox: 'view-box' }}
        >
          <circle r={RADIUS} fill={COLORS[0]} />
          {total > 1 && entries.map((entry, i) => (
            <path key={entry.id} d={slice(i * angle, (i + 1) * angle)} fill={colorAt(i, total)} />
          ))}
          {entries.map((entry, i) => (
            <text
              key={entry.id}
              transform={`rotate(${((i + 0.5) * angle - 90).toFixed(2)})`}
              x={TEXT_END}
              textAnchor="end"
              dominantBaseline="central"
              fontSize={sizeFor(labels[i], total)}
            >
              {labels[i]}
            </text>
          ))}
        </motion.g>
        <circle r="19" className={s.hub} />
        <path d="M-9 -118 L9 -118 L0 -92 Z" className={s.pointer} />
      </svg>
      <Mic className={s.hubIcon} aria-hidden="true" />
    </div>
  );
}
