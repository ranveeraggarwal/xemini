import { SEO_FAQ_ITEMS, SEO_HIGHLIGHTS } from '@/lib/seo';
import styles from './LandingSeoContent.module.css';

export function LandingSeoContent() {
  return (
    <div className={styles.container}>
      <ul className={styles.highlights} aria-label="Key capabilities">
        {SEO_HIGHLIGHTS.map((item) => (
          <li key={item} className={styles.pill}>
            {item}
          </li>
        ))}
      </ul>

      <section className={styles.faqSection} aria-labelledby="faq-heading">
        <h2 id="faq-heading" className={styles.faqHeading}>
          FAQ
        </h2>
        <div className={styles.faqList}>
          {SEO_FAQ_ITEMS.map((item) => (
            <details key={item.question} className={styles.faqItem}>
              <summary className={styles.faqSummary}>
                <span>{item.question}</span>
                <span className={styles.faqPlus} aria-hidden="true">
                  +
                </span>
              </summary>
              <p className={styles.faqAnswer}>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
