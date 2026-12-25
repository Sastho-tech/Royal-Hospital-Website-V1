import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useSiteContent, pickSiteText } from '../context/SiteContentContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { useDebounced } from '../hooks/useDebounced.js';
import Img from '../components/Img.jsx';

const BLOG_CATEGORIES = [
  { key: 'All Updates', bn: 'সব আপডেট' },
  { key: 'New Doctor Joining', bn: 'নতুন ডাক্তার যোগদান' },
  { key: 'Hospital News', bn: 'হাসপাতালের খবর' },
  { key: 'Announcements', bn: 'বিজ্ঞপ্তি' },
  { key: 'Health Articles', bn: 'স্বাস্থ্য পরামর্শ' },
];

function localizeBlogCat(cat, lang) {
  if (lang !== 'bn') return cat;
  const found = BLOG_CATEGORIES.find((c) => c.key === cat);
  return found ? found.bn : cat;
}

export default function JournalPage() {
  const { content } = useSiteContent();
  const { lang, L } = useLanguage();
  const blogCopy = content.blogPage;
  const { slug } = useParams();
  const [articles, setArticles] = useState([]);
  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('All Updates');
  const [search, setSearch] = useState('');
  const searchQuery = useDebounced(search.trim());

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    if (slug) {
      api
        .getArticle(slug)
        .then((data) => {
          if (active) setArticle(data);
        })
        .catch((err) => {
          if (active) {
            setArticle(null);
            setError(err.message || 'Article not found');
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      const params = {};
      if (category !== 'All Updates') params.category = category;
      if (searchQuery) params.search = searchQuery;

      api
        .getJournal(params)
        .then((d) => {
          if (active) setArticles(d.articles || []);
        })
        .catch(() => {
          if (active) setArticles([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [slug, category, searchQuery]);

  if (slug) {
    if (loading) {
      return (
        <section className="section-pad page-loading">
          <div className="container" style={{ maxWidth: 840 }}>
            {L('Loading article...', 'পোস্ট লোড হচ্ছে...')}
          </div>
        </section>
      );
    }

    if (error || !article) {
      return (
        <section className="section-pad">
          <div className="container card" style={{ maxWidth: 720, gap: 16 }}>
            <h2 style={{ margin: 0 }}>{L('Post unavailable', 'পোস্টটি পাওয়া যায়নি')}</h2>
            <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
              {error || L('This post may have expired or been archived.', 'এই পোস্টটির মেয়াদ শেষ হয়েছে অথবা আর্কাইভ করা হয়েছে।')}
            </p>
            <Link to="/blog" className="btn btn-secondary" style={{ width: 'fit-content' }}>
              {L('← Back to Blog & News', '← ব্লগ ও সংবাদ পেজে ফিরুন')}
            </Link>
          </div>
        </section>
      );
    }

    return (
      <section className="section-pad">
        <div className="container" style={{ maxWidth: 840, display: 'flex', flexDirection: 'column', gap: 22 }}>
          <Link to="/blog" className="text-action-link" style={{ fontSize: 14.5, color: 'var(--slate-muted)' }}>
            {L('← Back to Blog & News', '← ব্লগ ও সংবাদ পেজে ফিরুন')}
          </Link>

          <div className="blog-detail-meta">
            <span>{localizeBlogCat(article.category, lang)}</span>
            <span aria-hidden="true">·</span>
            <span>{article.date}</span>
            {article.author && (
              <>
                <span aria-hidden="true">·</span>
                <span>{article.author}</span>
              </>
            )}
          </div>

          <h1 style={{ margin: 0, fontSize: 'clamp(1.9rem, 3.4vw, 2.7rem)', lineHeight: 1.16, color: 'var(--navy-deep)' }}>
            {article.title}
          </h1>

          {article.image && (
            <div className="blog-detail-hero-img">
              <Img
                priority
                sizes="(max-width: 768px) 60vw, 840px"
                src={article.image}
                alt={article.title}
              />
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {(article.paragraphs || []).map((p, i) => (
              <p key={i} style={{ margin: 0, fontSize: 17, lineHeight: 1.78, color: 'var(--navy-deep)' }}>
                {p}
              </p>
            ))}
          </div>

          {article.relatedDoctorSlug && (
            <div className="blog-related-doctor-box">
              <div>
                <p className="eyebrow" style={{ marginBottom: 4 }}>
                  {L('Specialist Chamber Available', 'বিশেষজ্ঞ চিকিৎসকের চেম্বারের সময় অ্যাভেলেবেল')}
                </p>
                <h3 style={{ margin: '0 0 4px', fontSize: 20, color: 'var(--navy-deep)' }}>
                  {L(
                    'Want to book an appointment with this specialist?',
                    'এই বিশেষজ্ঞ চিকিৎসকের অ্যাপয়েন্টমেন্ট নিতে চান?'
                  )}
                </h3>
                <p style={{ margin: 0, fontSize: 14.5, color: 'var(--slate-muted)' }}>
                  {L(
                    'View chamber days or submit an online serial request for confirmation by phone.',
                    'ডাক্তারের চেম্বারের সময় দেখুন অথবা অনলাইনে অ্যাপয়েন্টমেন্ট নিন—আমাদের টিম কল করে কনফার্ম করবে।'
                  )}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Link to={`/doctors/${article.relatedDoctorSlug}`} className="btn btn-outline">
                  {L('View doctor profile', 'ডাক্তারের প্রোফাইল দেখুন')}
                </Link>
                <Link
                  to={`/appointments?doctor=${encodeURIComponent(article.relatedDoctorSlug)}`}
                  className="btn btn-primary"
                >
                  <span>{L('Book an Appointment', 'অ্যাপয়েন্টমেন্ট নিন')}</span>
                  <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  const showFeatured = category === 'All Updates' && !searchQuery && articles.length > 0;
  const featuredPost = showFeatured ? articles[0] : null;
  const gridPosts = showFeatured ? articles.slice(1) : articles;

  return (
    <div>
      <section className="page-hero">
        <div className="ambient-mesh" aria-hidden="true">
          <div className="ambient-orb ambient-orb-1" />
          <div className="ambient-orb ambient-orb-2" />
        </div>
        <div className="container" style={{ position: 'relative', zIndex: 1 }}>
          <div className="eyebrow-row">
            <span className="eyebrow-rule" />
            <p className="eyebrow">{pickSiteText(lang, blogCopy.heroEyebrow, blogCopy.heroEyebrowBn, 'ব্লগ ও সংবাদ')}</p>
          </div>
          <h1 className="page-hero-title">
            {pickSiteText(lang, blogCopy.heroTitle, blogCopy.heroTitleBn, 'হাসপাতালের খবর, নতুন ডাক্তার আপডেট ও স্বাস্থ্য পরামর্শ')}
          </h1>
          <p className="section-lead" style={{ maxWidth: 660 }}>
            {pickSiteText(
              lang,
              blogCopy.heroDescription,
              blogCopy.heroDescriptionBn,
              'নতুন বিশেষজ্ঞ চিকিৎসক যোগদান, হেলথ ক্যাম্প বিজ্ঞপ্তি, রোগ নির্ণয় সেবা আপডেট এবং দৈনন্দিন স্বাস্থ্য পরামর্শ পড়ুন।'
            )}
          </p>
        </div>
      </section>

      <section className="section-pad">
        <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          {/* Category Filter + Search Bar */}
          <div className="blog-controls-bar">
            <div className="gallery-filter-bar" role="tablist" aria-label={L('Filter Blog and News by category', 'ক্যাটাগরি অনুযায়ী ব্লগ ও সংবাদ ফিল্টার করুন')}>
              {BLOG_CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  role="tab"
                  aria-selected={category === cat.key}
                  className={`gallery-filter-btn ${category === cat.key ? 'active' : ''}`}
                  onClick={() => setCategory(cat.key)}
                >
                  {L(cat.key, cat.bn)}
                </button>
              ))}
            </div>

            <div className="blog-search-wrap">
              <input
                type="search"
                className="input blog-search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={L('Search news, doctors, or tips...', 'খবর, ডাক্তার বা স্বাস্থ্য পরামর্শ খুঁজুন...')}
                aria-label={L('Search blog and news', 'ব্লগ ও সংবাদ সার্চ করুন')}
              />
            </div>
          </div>

          {loading ? (
            <div className="gallery-empty-box page-loading">{L('Loading hospital updates...', 'হাসপাতালের আপডেট লোড হচ্ছে...')}</div>
          ) : articles.length === 0 ? (
            <div className="gallery-empty-box">
              <p style={{ margin: 0, color: 'var(--slate-muted)' }}>
                {L('No published updates matched your filter.', 'এই ফিল্টারে কোনো পোস্ট পাওয়া যায়নি।')}
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setCategory('All Updates');
                  setSearch('');
                }}
              >
                {L('Reset filters', 'ফিল্টার রিসেট করুন')}
              </button>
            </div>
          ) : (
            <>
              {/* Featured Lead Post */}
              {featuredPost && (
                <Link to={`/blog/${featuredPost.slug}`} className="blog-featured-card">
                  <div className="blog-featured-media">
                    <Img
                      sizes="(max-width: 768px) 60vw, 620px"
                      src={featuredPost.image}
                      alt={featuredPost.title}
                    />
                  </div>
                  <div className="blog-featured-body">
                    <div className="blog-meta-line">
                      <span className="blog-meta-cat">{localizeBlogCat(featuredPost.category, lang)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{featuredPost.date}</span>
                      {featuredPost.pinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="blog-meta-pin">{L('Featured Update', 'গুরুত্বপূর্ণ আপডেট')}</span>
                        </>
                      )}
                    </div>
                    <h2 className="blog-featured-title">{featuredPost.title}</h2>
                    <p className="blog-featured-excerpt">{featuredPost.excerpt}</p>
                    <div className="blog-featured-foot">
                      <span className="blog-author-line">
                        {featuredPost.author
                          ? L(`By ${featuredPost.author}`, `লেখক: ${featuredPost.author}`)
                          : L('Royal Hospital Desk', 'রয়েল হাসপাতাল ডেস্ক')}
                      </span>
                      <span className="text-action-link" style={{ fontSize: 14.5, color: 'var(--berry)' }}>
                        <span>{L('Read full update', 'বিস্তারিত পড়ুন')}</span>
                        <span aria-hidden="true">↗</span>
                      </span>
                    </div>
                  </div>
                </Link>
              )}

              {/* Regular Feed Grid */}
              {gridPosts.length > 0 && (
                <div className="grid-3">
                  {gridPosts.map((item) => (
                    <Link key={item.id || item.slug} to={`/blog/${item.slug}`} className="journal-card" style={{ height: '100%' }}>
                      <div className="journal-img-wrap">
                        <Img src={item.image} alt={item.title} />
                      </div>
                      <div className="journal-card-body">
                        <div className="blog-meta-line">
                          <span className="blog-meta-cat">{localizeBlogCat(item.category, lang)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.date}</span>
                        </div>
                        <h3 style={{ margin: 0, fontSize: 20, lineHeight: 1.3, color: 'var(--navy-deep)' }}>
                          {item.title}
                        </h3>
                        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.65, color: 'var(--slate-muted)', flex: 1 }}>
                          {item.excerpt}
                        </p>
                        <span className="text-action-link" style={{ fontSize: 14, color: 'var(--berry)' }}>
                          <span>{L('Read story', 'বিস্তারিত পড়ুন')}</span>
                          <span aria-hidden="true">↗</span>
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
