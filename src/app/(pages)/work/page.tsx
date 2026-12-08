import ContactCta from '@/components/ContactCta'
import ScrollSculptureHero from '@/components/experience/ScrollSculptureHero'
import CaseStudyCard from '@/components/portfolio/CaseStudyCard'
import { getCaseStudy } from '@/content/case-studies'
import { site } from '@/content/site'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Selected Work & Case Studies',
  description: 'Explore software built by Ahmed Ali: TrackHRS, financial platforms, AI agents and real-time safety systems.',
  alternates: { canonical: '/work' },
}

const studies = ['trackhrs', 'hysab-kytab', 'agentx', 'omnivision'].map(getCaseStudy).filter((study) => study !== undefined)

export default function Page() {
  return (
    <div className="studio-work-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: studies.map((study, i) => ({ '@type': 'ListItem', position: i + 1, name: study.hero.title, url: site.url + '/work/' + study.slug })) }) }}
      />
      <ScrollSculptureHero variant="work" nextId="work-collection">
        <p className="studio-page-kicker">
          <span aria-hidden="true" /> Selected work / {String(studies.length).padStart(2, '0')} projects
        </p>
        <h1 className="studio-page-title">
          Less talk.
          <br />
          <em>More making.</em>
        </h1>
        <p className="sculpture-hero-description">Ideas turned into products people can use. A closer look at the platforms, the craft, and my part in bringing them to life.</p>
        <div className="studio-work-disciplines" aria-label="Project disciplines">
          <span>Digital products</span>
          <span>AI & automation</span>
          <span>Platform engineering</span>
        </div>
      </ScrollSculptureHero>
      <section id="work-collection" className="studio-work-collection sculpture-content-target" aria-labelledby="work-collection-title" data-motion-section="">
        <div className="container">
          <div className="work-collection-intro" data-motion-card="">
            <p className="work-collection-kicker">
              The selected collection <span>01 — {String(studies.length).padStart(2, '0')}</span>
            </p>
            <div>
              <h2 id="work-collection-title">
                Built to
                <br />
                <em>be used.</em>
              </h2>
              <p>From everyday team workflows to financial data and AI. Each case study shows the product, the decisions behind it and my contribution.</p>
            </div>
          </div>
          <div className="work-grid">
            {studies.map((study, i) => (
              <div className="work-collection-entry" key={study.slug}>
                <div className="work-collection-index" aria-hidden="true">
                  <span>PROJECT {String(i + 1).padStart(2, '0')}</span>
                  <span>{study.hero.title.replace(/\.$/, '')}</span>
                </div>
                <CaseStudyCard study={study} size={i === 0 ? 'large' : 'default'} />
              </div>
            ))}
          </div>
          <div className="work-collection-footnote" data-motion-card="">
            <span>Different challenges. The same attention to the whole product.</span>
            <span>Web / Desktop / AI / Systems</span>
          </div>
        </div>
      </section>
      <ContactCta />
    </div>
  )
}
