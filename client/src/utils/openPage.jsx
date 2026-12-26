import { useLanguage } from '../context/LanguageContext.jsx';

const KEY = 'royal_page_retry';
const TRIES = 12;
const WAIT_MS = 3000;

function PageNotLoaded() {
  const { L } = useLanguage();
  return (
    <section className="section-pad" role="alert">
      <div className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 30 }}>{L('This page could not load', 'পেজটি লোড হয়নি')}</h1>
        <p style={{ margin: 0 }}>
          {L(
            'Please check your internet connection and try again, or call +880 1780-800071.',
            'ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন, অথবা +880 1780-800071 নম্বরে কল করুন।'
          )}
        </p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          {L('Try again', 'আবার চেষ্টা করুন')}
        </button>
      </div>
    </section>
  );
}

function readTries() {
  try {
    const { path, count, at } = JSON.parse(sessionStorage.getItem(KEY));
    return path === window.location.pathname && Date.now() - at < 30_000 ? count : 0;
  } catch {
    return 0;
  }
}

/**
 * Loads the code of a page the visitor opens. While an update of the website goes out, its files can
 * be missing for some seconds, and an open tab may ask for files of the previous version.
 * Then the browser reloads until they are there, and the visitor keeps seeing the loading state.
 */
export async function openPage(load) {
  try {
    const page = await load();
    sessionStorage.removeItem(KEY);
    return page;
  } catch (err) {
    const count = readTries();
    if (count >= TRIES) {
      sessionStorage.removeItem(KEY);
      return { default: PageNotLoaded };
    }
    if (count > 0) await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    // The browser may have kept a wrong copy of the file: replace it first
    const [file] = String(err?.message).match(/https?:\S+\.js/) || [];
    if (file) await fetch(file, { cache: 'reload' }).catch(() => {});
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ path: window.location.pathname, count: count + 1, at: Date.now() })
    );
    window.location.reload();
    return new Promise(() => {}); // Stays in the loading state until the reload
  }
}
