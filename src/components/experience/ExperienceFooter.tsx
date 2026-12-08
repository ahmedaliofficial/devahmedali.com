import PrivacySettingsButton from '@/components/footer/PrivacySettingsButton'
import Arrow from '@/components/ui/Arrow'
import { site } from '@/content/site'
import Link from 'next/link'

export default function ExperienceFooter() {
  return (
    <footer className="exp-footer" id="contact" aria-labelledby="exp-contact-heading">
      <h2 id="exp-contact-heading" className="sr-only">
        Contact Ahmed Ali
      </h2>
      <div className="exp-footer-details footer-reveal">
        <div className="exp-footer-email">
          <span>Say hello</span>
          <a href={`mailto:${site.email}`}>
            {site.email}
            <Arrow diagonal />
          </a>
        </div>
        <a className="exp-footer-call" href={site.socials.calendly} target="_blank" rel="noreferrer">
          Or find a time to talk <Arrow diagonal />
        </a>
        <nav className="exp-footer-socials" aria-label="Social links">
          <a href={site.socials.github} target="_blank" rel="noreferrer">
            GitHub <Arrow diagonal />
          </a>
          <a href={site.socials.linkedin} target="_blank" rel="noreferrer">
            LinkedIn <Arrow diagonal />
          </a>
        </nav>
      </div>
      <div className="exp-footer-signature footer-reveal" aria-hidden="true">
        AHMED ALI<span className="footer-signature-mark">✳</span>
      </div>
      <div className="exp-footer-bottom footer-reveal">
        <p>
          © {new Date().getFullYear()} {site.name}
        </p>
        <nav aria-label="Legal and page links">
          <Link href="/privacy-policy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <PrivacySettingsButton />
          <a href="#main-content">Back to top ↑</a>
        </nav>
      </div>
    </footer>
  )
}
