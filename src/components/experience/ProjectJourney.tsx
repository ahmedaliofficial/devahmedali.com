import Arrow from '@/components/ui/Arrow'
import Image from 'next/image'
import Link from 'next/link'
import ProjectJourneyMotion from './ProjectJourneyMotion'

const projects = [
  {
    slug: 'trackhrs',
    name: 'TrackHRS',
    category: 'SaaS · Web · Desktop',
    contribution: 'Product engineering & architecture',
    description: 'One workspace for projects, clients, time and people. Built across the web experience, native desktop tracker and backend services.',
    image: '/images/work/trackhrs-mockup.webp',
    alt: 'TrackHRS dashboard and project board presented in an illustrative product mockup with demo data',
    credit: 'Product mockup · Demo workspace',
    width: 1536,
    height: 1024,
  },
  {
    slug: 'agentx',
    name: 'AgentX',
    category: 'AI platform · Developer tools',
    contribution: 'Architecture & integrations',
    description: 'Connecting a product idea with generated code, live previews and publishing in one AI workspace.',
    image: '/images/work/agentx-mockup.webp',
    alt: 'Illustrative AgentX desktop mockup showing an AI app-building workspace and a generated website preview',
    credit: 'Product mockup · Based on product documentation',
    width: 1536,
    height: 1024,
  },
  {
    slug: 'hysab-kytab',
    name: 'Hysab Kytab',
    category: 'FinTech · Distributed systems',
    contribution: 'Backend architecture & integrations',
    description: 'The financial data services behind clearer spending insights, everyday budgets and better money habits.',
    image: '/images/work/hysab-official.webp',
    alt: 'Official Hysab Kytab artwork showing mobile budgeting, spending and transaction tools',
    credit: 'Official product artwork · Backend contribution',
    width: 1200,
    height: 1504,
  },
] as const

/** A readable project gallery with optional, restrained depth as it enters view. */
export default function ProjectJourney() {
  return (
    <section id="selected-work" className="pj-section" aria-labelledby="work-heading">
      <div className="pj-heading">
        <div className="pj-heading-meta exp-reveal">
          <p>
            <span aria-hidden="true" /> Selected projects
          </p>
          <span>01 — 03</span>
        </div>
        <div className="pj-heading-row exp-reveal">
          <h2 id="work-heading">
            Ideas in the
            <br />
            <em>real world.</em>
          </h2>
          <div>
            <p>
              Useful products. Thoughtful interfaces.
              <br />
              The systems that make them work.
            </p>
            <Link href="/work" className="exp-text-link">
              Explore all work <Arrow diagonal />
            </Link>
          </div>
        </div>
      </div>

      <ProjectJourneyMotion>
        <div className="pj-gallery">
          {projects.map((project, index) => (
            <article key={project.slug} id={`project-${project.slug}`} className={`pj-project pj-project-${project.slug}`} data-project-panel aria-labelledby={`project-title-${project.slug}`}>
              <figure className="pj-figure">
                <Link href={`/work/${project.slug}`} className="pj-visual" aria-label={`Explore the ${project.name} case study`}>
                  <div className="pj-visual-backdrop" aria-hidden="true" />
                  <span className="pj-visual-index" aria-hidden="true">
                    0{index + 1} / 03
                  </span>
                  <div className="pj-visual-media">
                    <div className="pj-image-wrap">
                      <Image src={project.image} alt={project.alt} width={project.width} height={project.height} sizes={index === 0 ? '(max-width: 767px) 92vw, 90vw' : '(max-width: 767px) 92vw, 44vw'} />
                    </div>
                  </div>
                  <span className="pj-open" aria-hidden="true">
                    <span>View project</span>
                    <Arrow diagonal />
                  </span>
                  <span className="pj-visual-caption" aria-hidden="true">
                    {project.category}
                  </span>
                </Link>
                <figcaption>{project.credit}</figcaption>
              </figure>
              <div className="pj-project-info">
                <div>
                  <p className="pj-contribution">{project.contribution}</p>
                  <h3 id={`project-title-${project.slug}`}>
                    <Link href={`/work/${project.slug}`}>
                      {project.name}
                      <Arrow diagonal />
                    </Link>
                  </h3>
                </div>
                <p className="pj-project-description">{project.description}</p>
              </div>
            </article>
          ))}
        </div>
      </ProjectJourneyMotion>
      <div className="pj-endnote">
        <p>Different products. The same care for every layer.</p>
        <a href="#capabilities">
          What I can build with you <Arrow diagonal />
        </a>
      </div>
    </section>
  )
}
