import Pagination from '@/components/blog/Pagination'
import PostCard from '@/components/blog/PostCard'
import TagNav from '@/components/blog/TagNav'
import ContactCta from '@/components/ContactCta'
import ScrollSculptureHero from '@/components/experience/ScrollSculptureHero'
import type { PostMeta } from '@/lib/blog'

type BlogListingProps = {
  eyebrow: string
  title: string
  description: string
  /** Already sliced to the current page by the route. */
  posts: PostMeta[]
  currentPage: number
  pageCount: number
  basePath: string
  activeTagSlug?: string
}

/**
 * The shared body of /blog, /blog/page/[page], /blog/tag/[tag] and its pages.
 * Keeping one renderer means the four routes cannot drift apart.
 */
const BlogListing = ({ eyebrow, title, description, posts, currentPage, pageCount, basePath, activeTagSlug }: BlogListingProps) => (
  <div className="studio-writing studio-editorial-writing">
    <ScrollSculptureHero variant="writing" nextId="writing-index" className="writing-scroll-hero">
      <div className="editorial-sculpture-copy">
        <p className="studio-page-kicker">
          <span aria-hidden="true" /> {eyebrow}
        </p>
        <div className="studio-writing-heading">
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </div>
    </ScrollSculptureHero>

    <section id="writing-index" data-motion-section="writing-index" className="studio-writing-index studio-writing-index--scroll">
      <div className="container">
        <div className="studio-writing-edition" data-motion-heading>
          <span>THE FIELD NOTES</span>
          <span>
            Edition {String(currentPage).padStart(2, '0')} / {String(pageCount).padStart(2, '0')}
          </span>
        </div>
        <div className="writing-index-intro" data-motion-heading>
          <h2>
            Notes from
            <br />
            <em>the build.</em>
          </h2>
          <p>Ideas, decisions and lessons from the work. A place to look closer at how software is made, and why the details matter.</p>
        </div>
        <details className="studio-writing-topics" open={Boolean(activeTagSlug)}>
          <summary>
            Browse by topic <span aria-hidden="true">+</span>
          </summary>
          <TagNav activeSlug={activeTagSlug} className="studio-writing-topic-links" />
        </details>

        {posts.length === 0 ? (
          <p className="text-default-500 text-lg">No posts published yet. The first ones are on their way.</p>
        ) : (
          <>
            <div className="studio-writing-grid writing-featured-grid">
              {posts.map((post) => (
                <PostCard key={post.slug} post={post} />
              ))}
            </div>

            <Pagination currentPage={currentPage} pageCount={pageCount} basePath={basePath} />
          </>
        )}
      </div>
    </section>

    <ContactCta />
  </div>
)

export default BlogListing
