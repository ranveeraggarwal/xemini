import {
  SEO_FAQ_ITEMS,
  SEO_FEATURES,
  SEO_HOW_TO_STEPS,
} from '@/lib/seo';
import styles from './LandingSeoContent.module.css';

export function LandingSeoContent() {
  return (
    <div className={styles.container}>
      <section className={styles.section} aria-labelledby="how-it-works-heading">
        <div className={styles.sectionHeader}>
          <span className={styles.eyebrow}>How it works</span>
          <h2 id="how-it-works-heading" className={styles.sectionTitle}>
            Convert a Google Gemini share link to PNG slides in seconds
          </h2>
        </div>

        <ol className={styles.stepsGrid}>
          {SEO_HOW_TO_STEPS.map((item) => (
            <li key={item.step} className={`studio-panel ${styles.stepCard}`}>
              <span className={styles.stepBadge} aria-hidden="true">
                {item.step}
              </span>
              <h3 className={styles.cardTitle}>{item.title}</h3>
              <p className={styles.cardDesc}>{item.description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.section} aria-labelledby="features-heading">
        <div className={styles.sectionHeader}>
          <span className={styles.eyebrow}>Built for social feeds</span>
          <h2 id="features-heading" className={styles.sectionTitle}>
            Clean Gemini chat screenshots without manual cropping
          </h2>
        </div>

        <div className={styles.featuresGrid}>
          {SEO_FEATURES.map((feature) => (
            <article
              key={feature.title}
              className={`studio-panel ${styles.featureCard}`}
            >
              <h3 className={styles.cardTitle}>{feature.title}</h3>
              <p className={styles.cardDesc}>{feature.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="faq-heading">
        <div className={styles.sectionHeader}>
          <span className={styles.eyebrow}>FAQ</span>
          <h2 id="faq-heading" className={styles.sectionTitle}>
            Frequently asked questions
          </h2>
        </div>

        <div className={styles.faqList}>
          {SEO_FAQ_ITEMS.map((item) => (
            <details
              key={item.question}
              className={`studio-panel ${styles.faqItem}`}
            >
              <summary className={styles.faqSummary}>
                <span>{item.question}</span>
                <span className={styles.faqChevron} aria-hidden="true">
                  +
                </span>
              </summary>
              <p className={styles.faqAnswer}>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className={styles.footer}>
        <p className={styles.footerText}>
          <strong>Xemini</strong> — Free Google Gemini chat screenshot &amp;
          social carousel generator for X (Twitter), Threads, Instagram, and
          LinkedIn.
        </p>
      </footer>
    </div>
  );
}
