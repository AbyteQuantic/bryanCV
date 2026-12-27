import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, Star, X } from 'lucide-react';
import s from './roulette.module.scss';

export function Button({ variant = 'primary', busy, className = '', children, ...props }) {
  return (
    <button type="button" className={`${s.button} ${s[variant]} ${className}`} aria-busy={busy || undefined} {...props} disabled={busy || props.disabled}>
      {children}
    </button>
  );
}

export function ConfirmButton({ onConfirm, question, children, ...props }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return undefined;
    const timer = setTimeout(() => setAsking(false), 4000);
    return () => clearTimeout(timer);
  }, [asking]);
  return (
    <Button
      {...props}
      variant={asking ? 'danger' : props.variant || 'quiet'}
      onClick={() => {
        setAsking(!asking);
        if (asking) onConfirm();
      }}
    >
      {asking ? question : children}
    </Button>
  );
}

export function Stepper({ value, min, max, onChange, label, unit = 'un cupo' }) {
  return (
    <div className={s.stepper} role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`Quitar ${unit}`}>
        <Minus />
      </button>
      <output aria-live="polite">{value}</output>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`Agregar ${unit}`}>
        <Plus />
      </button>
    </div>
  );
}

export function Stars({ value, size = 18 }) {
  return (
    <span className={s.stars} role="img" aria-label={`${value.toFixed(1)} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={s.starSlot} style={{ width: size, height: size }}>
          <Star size={size} className={s.starEmpty} />
          <span style={{ width: `${Math.max(0, Math.min(1, value - n + 1)) * 100}%` }}>
            <Star size={size} className={s.starFull} />
          </span>
        </span>
      ))}
    </span>
  );
}

export function Sheet({ open, onClose, title, children }) {
  const [host, setHost] = useState(null);
  const panel = useRef(null);
  useEffect(() => setHost(document.getElementById('roulette-layer')), []);
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    panel.current?.focus();
    return () => opener?.focus?.();
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!host) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className={s.backdrop} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.section
            ref={panel}
            tabIndex={-1}
            className={s.sheet}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <h2>{title}</h2>
              <button type="button" className={s.iconButton} onClick={onClose} aria-label="Cerrar">
                <X />
              </button>
            </header>
            {children}
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    host
  );
}
