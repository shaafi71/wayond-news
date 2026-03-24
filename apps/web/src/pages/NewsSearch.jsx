import React, { useState, useEffect } from 'react';
import {
  Search, RefreshCw, ExternalLink, Sparkles, TrendingUp,
  Newspaper, CheckCircle, X, Database, Wifi
} from 'lucide-react';
import {
  searchNews, getTrendingNews, getRealEstateNews,
  refetchNews, generateFromArticle, resolveImageUrl,
} from '../lib/api';

export default function NewsSearch() {
  const [keywords, setKeywords]       = useState('');
  const [articles, setArticles]       = useState([]);
  const [loading, setLoading]         = useState(true);   // initial DB load
  const [searching, setSearching]     = useState(false);  // keyword search
  const [refetching, setRefetching]   = useState(false);  // live API refetch
  const [generating, setGenerating]   = useState(null);
  const [successMsg, setSuccessMsg]   = useState('');
  const [activeTab, setActiveTab]     = useState('all');  // 'all' | 'real_estate'
  const [sortBy, setSortBy]           = useState('score'); // 'score' uses pipeline_score (recency-boosted) — freshest relevant articles first
  const [lastFetched, setLastFetched] = useState(null);
  const [totalInDb, setTotalInDb]     = useState(0);
  const [dataSource, setDataSource]   = useState('');     // 'db' | 'api_fresh'

  // ── On mount: load from DB — if empty, auto-fetch from API ───────────────
  useEffect(() => {
    loadFromDb('all');
  }, []);

  const loadFromDb = async (tab = activeTab, sort = sortBy) => {
    setLoading(true);
    setDataSource('');
    try {
      const res = tab === 'real_estate'
        ? await getRealEstateNews(7, 60, sort)
        : await getTrendingNews(7, 60, sort);

      const data = res.data;
      const fetched = data.articles || [];

      if (fetched.length === 0 && tab === 'all') {
        // DB is empty — auto-fetch from NewsAPI on first visit
        setLoading(false);
        await handleRefetch();
        return;
      }

      setArticles(fetched);
      setTotalInDb(data.total_in_db || data.count || 0);
      setLastFetched(data.last_fetched || null);
      setDataSource('db');
    } catch (e) {
      console.error('DB load failed:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setKeywords('');
    loadFromDb(tab, sortBy);
  };

  const handleSortChange = (newSort) => {
    setSortBy(newSort);
    setKeywords('');
    loadFromDb(activeTab, newSort);
  };

  // ── Keyword search — searches DB, no API call ─────────────────────────────
  const handleSearch = async () => {
    if (!keywords.trim()) return;
    setSearching(true);
    setSuccessMsg('');
    try {
      const res = await searchNews(keywords, 40, 7);
      setArticles(res.data.articles || []);
      setDataSource('db');
    } catch (e) {
      console.error('Search failed:', e);
      alert('Search failed');
    }
    setSearching(false);
  };

  const handleClearSearch = () => {
    setKeywords('');
    loadFromDb(activeTab);
  };

  // ── Refetch — ONLY WAY to call NewsAPI manually ───────────────────────────
  const handleRefetch = async () => {
    setRefetching(true);
    setSuccessMsg('');
    try {
      const res = await refetchNews(7);
      const data = res.data;
      if (data.ok) {
        setArticles(data.articles || []);
        setTotalInDb(data.count || 0);
        setLastFetched(new Date().toISOString());
        setDataSource('api_fresh');
        setSuccessMsg(`✅ Refetched ${data.fetched} articles from NewsAPI — ${data.saved} new saved`);
        setTimeout(() => setSuccessMsg(''), 6000);
      } else {
        alert('Refetch returned no articles. Try again later.');
      }
    } catch (e) {
      console.error('Refetch failed:', e);
      alert('Refetch failed. Check server logs.');
    }
    setRefetching(false);
  };

  // ── Generate post from article ────────────────────────────────────────────
  const handleGenerateFromArticle = async (article, index) => {
    setGenerating(index);
    try {
      const res = await generateFromArticle({
        title:             article.title,
        content:           article.body || article.description || article.content || '',
        source:            article.source?.title || article.source || 'News',
        url:               article.url || '',
        platform:          'instagram',
        generate_image:    true,
        article_image_url: article.article_image_url || article.image || null,
      });
      if (res.data.success) {
        setSuccessMsg(`✅ Post created: "${article.title.slice(0, 50)}..."`);
        setTimeout(() => setSuccessMsg(''), 5000);
      }
    } catch (e) {
      console.error('Generate failed:', e);
      alert('Failed to generate post');
    }
    setGenerating(null);
  };

  // ── Helpers ───────────────────────────────────────────────────────────────
  const formatDate = (d) => {
    if (!d) return '';
    try { return new Date(d).toLocaleDateString('en-AE', { day: 'numeric', month: 'short', year: 'numeric' }); }
    catch { return (d || '').slice(0, 10); }
  };

  const timeSince = (iso) => {
    if (!iso) return null;
    const diff = Math.floor((Date.now() - new Date(iso)) / 60000);
    if (diff < 1)   return 'just now';
    if (diff < 60)  return `${diff}m ago`;
    if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
    return `${Math.floor(diff / 1440)}d ago`;
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">

      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-5 shrink-0">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">News Search</h1>
            <p className="text-sm text-gray-500 mt-0.5">Browse stored news or create posts from articles</p>
          </div>

          {/* DB status + Refetch button */}
          <div className="flex items-center gap-3">
            {/* DB status pill */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-500">
              <Database size={12} />
              {totalInDb > 0 ? (
                <span>{totalInDb} articles · {timeSince(lastFetched) || 'unknown'}</span>
              ) : (
                <span>No articles in DB</span>
              )}
            </div>

            {/* Refetch button — calls NewsAPI */}
            <button
              onClick={handleRefetch}
              disabled={refetching}
              className="flex items-center gap-2 px-4 py-2 bg-[#004e41] hover:bg-[#006b5a] disabled:bg-[#004e41]/60 text-white rounded-xl text-sm font-semibold shadow transition"
            >
              {refetching ? (
                <><RefreshCw size={15} className="animate-spin" /> Fetching from API...</>
              ) : (
                <><Wifi size={15} /> Refetch News</>
              )}
            </button>
          </div>
        </div>

        {/* Search bar */}
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="Search stored articles..."
              className="w-full pl-11 pr-10 py-3 border-2 border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#004e41]/40 focus:border-transparent transition"
            />
            {keywords && (
              <button
                onClick={handleClearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X size={16} />
              </button>
            )}
          </div>
          <button
            onClick={handleSearch}
            disabled={searching || !keywords.trim()}
            className="flex items-center gap-2 px-6 py-3 bg-[#004e41] hover:bg-[#006b5a] disabled:bg-gray-300 text-white rounded-xl font-semibold shadow-lg transition text-sm"
          >
            {searching ? <RefreshCw size={16} className="animate-spin" /> : <Search size={16} />}
            Search
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mt-3">
          {[
            { id: 'all',    label: 'All News', icon: Newspaper },
            { id: 'crypto', label: 'Crypto',   icon: TrendingUp },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => handleTabChange(id)}
              disabled={loading || searching}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition ${
                activeTab === id && !keywords
                  ? 'bg-[#004e41] text-white shadow'
                  : 'bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700'
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Success message */}
      {successMsg && (
        <div className="mx-6 mt-4 bg-green-50 border border-green-200 rounded-xl p-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-green-800 text-sm font-medium">
            <CheckCircle size={16} />
            {successMsg}
          </div>
          <button onClick={() => setSuccessMsg('')} className="text-green-600 hover:text-green-800">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Source indicator */}
      {dataSource && !loading && (
        <div className="mx-6 mt-2 flex items-center gap-1.5 text-xs text-gray-400">
          {dataSource === 'api_fresh'
            ? <><Wifi size={11} className="text-green-500" /> Live from NewsAPI</>
            : <><Database size={11} /> From database{lastFetched ? ` · last fetched ${timeSince(lastFetched)}` : ''}</>
          }
        </div>
      )}

      {/* Results */}
      <div className="flex-1 overflow-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <RefreshCw className="w-10 h-10 text-[#004e41] animate-spin mx-auto mb-3" />
              <p className="text-sm text-gray-600">{refetching ? "Fetching fresh news from API..." : "Loading articles..."}</p>
            </div>
          </div>
        ) : articles.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-16 text-center">
            <Database className="mx-auto text-gray-300 mb-4" size={48} />
            <h2 className="text-xl font-bold text-gray-900 mb-2">
              {keywords ? 'No matching articles' : 'No articles in database'}
            </h2>
            <p className="text-gray-500 mb-6">
              {keywords
                ? 'Try different keywords or clear the search'
                : 'Click Refetch News to pull fresh articles from NewsAPI'
              }
            </p>
            {!keywords && (
              <button
                onClick={handleRefetch}
                disabled={refetching}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#004e41] text-white rounded-xl font-semibold shadow-lg"
              >
                {refetching
                  ? <><RefreshCw size={16} className="animate-spin" /> Fetching...</>
                  : <><Wifi size={16} /> Refetch News</>
                }
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm text-gray-500 font-medium">
                {articles.length} articles
                {keywords && <span className="ml-1 text-gray-400">matching "{keywords}"</span>}
              </p>
              {/* Sort toggle — hidden during keyword search */}
              {!keywords && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-400 font-medium">Sort:</span>
                  <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs font-semibold">
                    {[
                      { id: 'latest', label: '🕐 Latest' },
                      { id: 'score',  label: '🏆 Top Score' },
                    ].map(opt => (
                      <button
                        key={opt.id}
                        onClick={() => handleSortChange(opt.id)}
                        className={`px-3 py-1.5 transition ${
                          sortBy === opt.id
                            ? 'bg-[#004e41] text-white'
                            : 'bg-white text-gray-500 hover:bg-gray-50'
                        }`}>
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {articles.map((article, idx) => (
              <div
                key={article._id || idx}
                className="bg-white border border-gray-200 hover:border-[#004e41]/30 rounded-xl p-4 transition group"
              >
                <div className="flex gap-4">
                  {/* Thumbnail */}
                  {(article.article_image_url || article.image) && (
                    <div className="flex-shrink-0 w-20 h-16 rounded-lg overflow-hidden bg-gray-100">
                      <img
                        src={article.article_image_url || article.image}
                        alt=""
                        className="w-full h-full object-cover"
                        onError={(e) => { e.target.parentElement.style.display = 'none'; }}
                      />
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-2 mb-1">
                      <h3 className="font-semibold text-gray-900 line-clamp-2 group-hover:text-[#004e41] transition flex-1">
                        {article.title}
                      </h3>
                      {article.category && (
                        <span className={`flex-shrink-0 text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                          article.category === 'real_estate'
                            ? 'bg-[#004e41]/10 text-[#004e41]'
                            : 'bg-[#d1ae4a]/20 text-[#9a7a1a]'
                        }`}>
                          {article.category === 'real_estate' ? '🏠 Real Estate' : '📊 General'}
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-gray-500 line-clamp-2 mb-2">
                      {article.content || 'No description available'}
                    </p>

                    <div className="flex items-center gap-3 text-xs text-gray-400">
                      <span className="font-medium text-gray-600">
                        {article.source?.title || article.source || 'Unknown'}
                      </span>
                      <span>•</span>
                      <span>{formatDate(article.published_date || article.dateTime)}</span>
                      {article.url && (
                        <>
                          <span>•</span>
                          <a
                            href={article.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#004e41] hover:underline flex items-center gap-1"
                          >
                            <ExternalLink size={11} /> Source
                          </a>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Create Post button */}
                  <div className="flex-shrink-0 flex items-center">
                    <button
                      onClick={() => handleGenerateFromArticle(article, idx)}
                      disabled={generating !== null}
                      className="px-4 py-2.5 bg-[#004e41] hover:bg-[#006b5a] disabled:bg-gray-300 text-white rounded-lg text-sm font-medium shadow transition flex items-center gap-2"
                    >
                      {generating === idx ? (
                        <><RefreshCw size={14} className="animate-spin" /> Creating...</>
                      ) : (
                        <><Sparkles size={14} /> Create Post</>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
