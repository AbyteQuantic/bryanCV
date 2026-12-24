import { useEffect } from 'react';
import Head from 'next/head';
import { Bowlby_One, Outfit } from 'next/font/google';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import s from './roulette.module.scss';

const display = Bowlby_One({ weight: '400', subsets: ['latin'], variable: '--display' });
const body = Outfit({ subsets: ['latin'], variable: '--body' });

const SITE = 'https://www.brayanmurcia.lat';
const BACKGROUND = '#07292b';

export default function Shell({ title, description, toast, children }) {
  useEffect(() => {
    const previous = { lang: document.documentElement.lang, background: document.body.style.background };
    document.documentElement.lang = 'es';
    document.body.style.background = BACKGROUND;
    return () => {
      document.documentElement.lang = previous.lang;
      document.body.style.background = previous.background;
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <Head>
        <title>{title}</title>
        <meta key="description" name="description" content={description} />
        <meta key="robots" name="robots" content="noindex" />
        <meta key="theme" name="theme-color" content={BACKGROUND} />
        <meta key="viewport" name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta key="og:title" property="og:title" content={title} />
        <meta key="og:description" property="og:description" content={description} />
        <meta key="og:image" property="og:image" content={`${SITE}/img/roulette/og.jpg`} />
        <meta key="og:type" property="og:type" content="website" />
      </Head>
      <div className={`${display.variable} ${body.variable} ${s.shell}`}>
        <main className={s.main}>{children}</main>
        <div id="roulette-layer" />
        <div className={s.toasts} role="status">
          <AnimatePresence>
            {toast && (
              <motion.p key={toast} initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}>
                {toast}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}
