import type { CSSProperties } from 'react';
import Link from 'next/link';
import LogoMark from './LogoMark';
import Morph from './Morph';
import styles from './Rebrand.module.css';

const HEXP = 'https://hexp.studio';

/*
  The whole site. Ravora Apps provides its services under the name hexp, so
  this page has one job: say so, and send people on to hexp.studio.

  It is also what any old address lands on (see src/app/not-found.tsx), so
  /about, /contact and anything else once linked still explains itself.
*/

/*
  With no script at all, show the copy and the finished mark at once instead of
  waiting for the stylesheet's failsafe. Attribute selectors, because the class
  names here are generated.
*/
const NO_SCRIPT = `
[data-late]{opacity:1!important;transform:none!important;animation:none!important}
[data-tiles]{display:none!important}
[data-still]{display:block!important}
[data-field]{--reach:100%!important;animation:none!important}
`;

function Arrow() {
  return (
    <svg className={styles.arrow} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d="M3 8h9M8.5 4.5 12 8l-3.5 3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
    </svg>
  );
}

const step = (i: number) => ({ '--i': i }) as CSSProperties;

export default function Rebrand() {
  return (
    <div className={styles.page} data-rebrand>
      <noscript>
        <style dangerouslySetInnerHTML={{ __html: NO_SCRIPT }} />
      </noscript>

      <header className={styles.top}>
        <Link href="/" className={styles.brand} aria-label="Ravora Apps">
          <LogoMark priority />
          <span className={styles.wordmark}>
            Ravora
            <span className={styles.wordmarkSub}>Apps</span>
          </span>
        </Link>

        <a href={HEXP} className={styles.topLink}>
          hexp.studio
          <Arrow />
        </a>
      </header>

      <main id="content" className={styles.hero}>
        <Morph />

        <h1 className={styles.title}>
          <span className={`${styles.line} ${styles.first}`}>We build great things.</span>{' '}
          <span
            className={`${styles.line} ${styles.second} ${styles.late}`}
            style={step(0)}
            data-late
          >
            We provide services under the name <span className={styles.hexp}>hexp.</span>
          </span>
        </h1>

        <div className={`${styles.actions} ${styles.late}`} style={step(1)} data-late>
          <a href={HEXP} className={styles.cta}>
            Continue to hexp.studio
            <Arrow />
          </a>
        </div>
      </main>

      <footer className={styles.foot}>
        <p>&copy; {new Date().getFullYear()} Ravora Apps OPC Private Limited</p>
        <p>Chennai, India</p>
      </footer>
    </div>
  );
}
