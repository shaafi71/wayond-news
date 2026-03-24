import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle, XCircle, TrendingUp, Globe, Building2,
  ChevronLeft, ChevronRight, RefreshCw, BarChart2,
  ThumbsUp, ThumbsDown, Minus, Star, Filter, Info, CheckSquare,
  ExternalLink } from 'lucide-react';
import api from '../lib/api';

const PER_PAGE = 20;

const TABS = [
  { id: 'all',       label: 'All',         icon: BarChart2,   filter: {} },
  { id: 'top_picks', label: '⭐ Top Picks', icon: Star,        filter: { decision: 'approved' }, topOnly: true },
  { id: 'approved',  label: 'Approved',    icon: CheckCircle, filter: { decision: 'approved' } },
  { id: 'rejected',  label: 'Rejected',    icon: XCircle,     filter: { decision: 'rejected' } },
  { id: 'created',   label: 'Created',     icon: CheckSquare, filter: { decision: 'created'  } },
  { id: 'positive',  label: 'Positive',    icon: ThumbsUp,    filter: { sentiment: 'positive' } },
  { id: 'negative',  label: 'Negative',    icon: ThumbsDown,  filter: { sentiment: 'negative' } },
  { id: 'bitcoin',   label: 'Bitcoin',     icon: TrendingUp,  filter: { category: 'bitcoin'  } },
  { id: 'altcoins',  label: 'Altcoins',    icon: TrendingUp,  filter: { category: 'altcoins' } },
  { id: 'worldwide', label: 'Worldwide',   icon: Globe,       filter: { geography: 'worldwide' } },
];

function ScoreBar({ value, color }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 bg-gray-100 rounded-full h-1.5">
        <div
          className={`h-1.5 rounded-full ${color}`}
          style={{ width: `${Math.max(2, value)}%` }}
        />
      </div>
      <span className="text-xs font-mono w-7 text-right text-gray-500">{value}</span>
    </div>
  );
}

function DecisionBadge({ decision, articleStatus }) {
  if (articleStatus === 'created') return (
    <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-indigo-100 text-indigo-700">✅ Created</span>
  );
  return decision === 'approved'
    ? <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-semibold"><CheckCircle size={10} /> Approved</span>
    : <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-semibold"><XCircle size={10} /> Rejected</span>;
}

function SentimentBadge({ label }) {
  const map = {
    positive: 'bg-emerald-100 text-emerald-700',
    neutral:  'bg-gray-100 text-gray-600',
    negative: 'bg-red-100 text-red-700',
  };
  const icons = { positive: '😊', neutral: '😐', negative: '😞' };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${map[label] || map.neutral}`}>
      {icons[label] || '😐'} {label}
    </span>
  );
}

function CategoryBadge({ category }) {
  const map = {
    real_estate:    'bg-[#004e41]/10 text-[#004e41]',
    economy:        'bg-blue-100 text-blue-700',
    technology:     'bg-purple-100 text-purple-700',
    politics:       'bg-orange-100 text-orange-700',
    infrastructure: 'bg-yellow-100 text-yellow-700',
    lifestyle:      'bg-pink-100 text-pink-700',
    other:          'bg-gray-100 text-gray-600',
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${map[category] || map.other}`}>
      {category?.replace('_', ' ')}
    </span>
  );
}

function Pagination({ page, pages, total, perPage, onChange }) {
  if (pages <= 1) return null;
  const start = (page - 1) * perPage + 1;
  const end   = Math.min(page * perPage, total);

  const pageNums = () => {
    const nums = [];
    if (pages <= 7) {
      for (let i = 1; i <= pages; i++) nums.push(i);
    } else {
      nums.push(1);
      if (page > 3) nums.push('...');
      for (let i = Math.max(2, page - 1); i <= Math.min(pages - 1, page + 1); i++) nums.push(i);
      if (page < pages - 2) nums.push('...');
      nums.push(pages);
    }
    return nums;
  };

  return (
    <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-100">
      <span className="text-xs text-gray-400">
        Showing {start}–{end} of {total}
      </span>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onChange(page - 1)}
          disabled={page === 1}
          className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <ChevronLeft size={16} />
        </button>
        {pageNums().map((n, i) =>
          n === '...'
            ? <span key={`e${i}`} className="px-2 text-gray-400 text-sm">…</span>
            : <button
                key={n}
                onClick={() => onChange(n)}
                className={`w-8 h-8 rounded-lg text-sm font-medium transition ${
                  n === page
                    ? 'bg-[#004e41] text-white'
                    : 'hover:bg-gray-100 text-gray-700'
                }`}
              >{n}</button>
        )}
        <button
          onClick={() => onChange(page + 1)}
          disabled={page === pages}
          className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

function ArticleCard({ article, rank, highlighted, cardRef }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div ref={cardRef} className={`bg-white border rounded-xl p-4 transition ${
      highlighted
        ? 'ring-2 ring-[#004e41] border-[#004e41]'
        : article.article_status === 'created'
          ? 'border-indigo-200 hover:border-indigo-300 bg-indigo-50/30'
          : article.decision === 'approved'
            ? 'border-green-200 hover:border-green-300'
            : 'border-red-100 hover:border-red-200'
    }`}>
      <div className="flex gap-4">
        {/* Rank number */}
        {rank && (
          <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
            rank <= 3 ? 'bg-[#d1ae4a] text-white' : 'bg-gray-100 text-gray-500'
          }`}>
            {rank <= 3 ? '⭐' : rank}
          </div>
        )}

        <div className="flex-1 min-w-0">
          {/* Title + badges */}
          <div className="flex flex-wrap items-start gap-2 mb-2">
            <h3 className="font-semibold text-gray-900 flex-1 min-w-0 leading-snug">
              {article.url ? (
                <a
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#004e41] hover:underline transition"
                >
                  {article.title}
                </a>
              ) : article.title}
            </h3>
            <div className="flex items-center gap-1.5 shrink-0">
              {article.url && (
                <a
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Read original article"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500 hover:bg-[#004e41]/10 hover:text-[#004e41] transition"
                >
                  <ExternalLink size={10} /> Source
                </a>
              )}
              <DecisionBadge decision={article.decision} articleStatus={article.article_status} />
            </div>
          </div>

          {/* Meta row */}
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <SentimentBadge label={article.sentiment_label} />
            <CategoryBadge category={article.category} />
            {article.geography_label === 'uae'
              ? <span className="text-xs px-2 py-0.5 bg-[#004e41]/10 text-[#004e41] rounded-full">🇦🇪 UAE</span>
              : <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full">🌍 Worldwide</span>
            }
            {article.url ? (
              <a
                href={article.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-[#004e41] transition group"
              >
                {article.source} · {(article.published_date || '').slice(0, 10)}
                <ExternalLink size={10} className="opacity-0 group-hover:opacity-100 transition" />
              </a>
            ) : (
              <span className="text-xs text-gray-400">
                {article.source} · {(article.published_date || '').slice(0, 10)}
              </span>
            )}
          </div>

          {/* Scores */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 mb-3">
            <div>
              <div className="text-[10px] text-gray-400 mb-0.5 uppercase tracking-wide">Overall</div>
              <ScoreBar value={Math.round(article.overall_score || 0)} color="bg-[#004e41]" />
            </div>
            <div>
              <div className="text-[10px] text-gray-400 mb-0.5 uppercase tracking-wide">Relevance</div>
              <ScoreBar value={article.relevance_score || 0} color="bg-blue-400" />
            </div>
            <div>
              <div className="text-[10px] text-gray-400 mb-0.5 uppercase tracking-wide">Sentiment</div>
              <ScoreBar value={article.sentiment_score || 0} color="bg-emerald-400" />
            </div>
            <div>
              <div className="text-[10px] text-gray-400 mb-0.5 uppercase tracking-wide">Geography</div>
              <ScoreBar value={article.geography_score || 0} color="bg-purple-400" />
            </div>
            <div>
              <div className="text-[10px] text-gray-400 mb-0.5 uppercase tracking-wide">Recency</div>
              <ScoreBar value={article.recency_score || 0} color="bg-amber-400" />
            </div>
          </div>
          {/* Created badge */}
          {article.article_status === 'created' && (
            <div className="text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5 bg-indigo-50 text-indigo-700 mb-2">
              <CheckSquare size={12} className="flex-shrink-0" />
              Post created from this article
              {article.used_at && <span className="text-indigo-400 ml-1">· {new Date(article.used_at).toLocaleString()}</span>}
            </div>
          )}

          {/* Reason */}
          {article.reason && (
            <div className={`text-xs px-3 py-1.5 rounded-lg flex items-start gap-1.5 ${
              article.decision === 'approved'
                ? 'bg-green-50 text-green-700'
                : 'bg-red-50 text-red-700'
            }`}>
              <Info size={12} className="mt-0.5 flex-shrink-0" />
              {article.reason}
            </div>
          )}

          {/* Content preview toggle */}
          {article.content && (
            <button
              onClick={() => setExpanded(e => !e)}
              className="text-xs text-gray-400 hover:text-gray-600 mt-2"
            >
              {expanded ? 'Hide content ▲' : 'Show content ▼'}
            </button>
          )}
          {expanded && (
            <p className="text-xs text-gray-500 mt-2 line-clamp-5 leading-relaxed">
              {article.content?.slice(0, 600)}...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function NewsFilter() {
  const [activeTab, setActiveTab]   = useState('all');
  const [sortBy, setSortBy]         = useState('score'); // 'score' | 'latest'
  const [articles, setArticles]     = useState([]);
  const [total, setTotal]           = useState(0);
  const [pages, setPages]           = useState(1);
  const [page, setPage]             = useState(1);
  const [loading, setLoading]       = useState(true);
  const [stats, setStats]           = useState(null);

  const [searchParams]  = useSearchParams();
  const highlightUrl    = searchParams.get('highlight') || '';
  const highlightRef    = useRef(null);

  const fetchStats = async () => {
    try {
      const res = await api.get('/api/news/scored/stats');
      setStats(res.data);
    } catch (e) { console.error('Stats failed', e); }
  };

  const fetchArticles = useCallback(async (tab, pg, sort = sortBy) => {
    setLoading(true);
    try {
      const tabConfig = TABS.find(t => t.id === tab);
      const filter    = tabConfig?.filter || {};
      const limit     = tabConfig?.topOnly ? 3 : PER_PAGE;

      const params = {
        ...filter,
        page:      tabConfig?.topOnly ? 1 : pg,
        per_page:  limit,
        days_back: 7,
        sort_by:   tabConfig?.topOnly ? 'score' : sort,  // top picks always by score
      };

      const res = await api.get('/api/news/scored', { params });
      setArticles(res.data.articles || []);
      setTotal(res.data.total || 0);
      setPages(tabConfig?.topOnly ? 1 : (res.data.pages || 1));
    } catch (e) {
      console.error('Fetch failed', e);
    } finally {
      setLoading(false);
    }
  }, [sortBy]);

  useEffect(() => {
    fetchStats();
    fetchArticles(activeTab, 1);
  }, []);

  // When navigated from AutoPosts/Published with ?highlight=<url>, force All tab
  useEffect(() => {
    if (highlightUrl) {
      setActiveTab('all');
      setPage(1);
      fetchArticles('all', 1);
    }
  }, [highlightUrl]);

  // Scroll to highlighted article once loaded
  useEffect(() => {
    if (highlightUrl && articles.length > 0 && highlightRef.current) {
      setTimeout(() => {
        highlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    }
  }, [articles, highlightUrl]);

  const handleSortChange = (newSort) => {
    setSortBy(newSort);
    fetchArticles(activeTab, 1, newSort);
  };

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setPage(1);
    fetchArticles(tabId, 1);
  };

  const handlePageChange = (pg) => {
    setPage(pg);
    fetchArticles(activeTab, pg);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const tabConfig = TABS.find(t => t.id === activeTab);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {highlightUrl && (
        <div className="flex items-center gap-3 px-6 py-2.5 bg-[#004e41]/8 border-b border-[#004e41]/20 text-sm shrink-0">
          <button onClick={() => window.history.back()}
            className="flex items-center gap-1.5 font-semibold text-[#004e41] hover:underline">
            ← Back to Auto Posts
          </button>
          <span className="text-gray-400">·</span>
          <span className="text-gray-500">Showing source article for the selected post</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-5 shrink-0">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">News Filter</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              LLM-scored articles — understand why each article was approved or rejected
            </p>
          </div>
          <button
            onClick={() => { fetchStats(); fetchArticles(activeTab, page); }}
            className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-xl text-sm font-medium"
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        {/* Stats bar */}
        {stats && (
          <div className="grid grid-cols-4 gap-3 mb-4">
            {[
              { label: 'Total Scored',  value: stats.total,       color: 'text-gray-700',   bg: 'bg-gray-50'    },
              { label: 'Approved',      value: stats.approved,    color: 'text-green-700',  bg: 'bg-green-50'   },
              { label: 'Rejected',      value: stats.rejected,    color: 'text-red-700',    bg: 'bg-red-50'     },
              { label: 'Created',       value: stats.created ?? 0, color: 'text-indigo-700', bg: 'bg-indigo-50'  },
              { label: 'Avg Score',     value: `${stats.avg_score ?? 0}/100`, color: 'text-[#004e41]', bg: 'bg-[#004e41]/5' },
            ].map(({ label, value, color, bg }) => (
              <div key={label} className={`${bg} rounded-xl px-4 py-3`}>
                <div className={`text-xl font-bold ${color}`}>{value}</div>
                <div className="text-xs text-gray-500">{label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => handleTabChange(id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                activeTab === id
                  ? 'bg-[#004e41] text-white shadow'
                  : 'bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700'
              }`}
            >
              <Icon size={13} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <RefreshCw className="w-8 h-8 text-[#004e41] animate-spin" />
          </div>
        ) : articles.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-16 text-center">
            <Filter className="mx-auto text-gray-300 mb-4" size={40} />
            <h2 className="text-lg font-bold text-gray-900 mb-2">No articles in this category</h2>
            <p className="text-sm text-gray-500">
              Articles will appear here after the next pipeline run or Refetch on the News page.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-gray-500">
                {tabConfig?.topOnly
                  ? `Top ${articles.length} articles — these will be used to create posts`
                  : `${total} articles · page ${page} of ${pages}`
                }
              </p>
              {/* Sort toggle — hidden on Top Picks */}
              {!tabConfig?.topOnly && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-400 font-medium">Sort:</span>
                  <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs font-semibold">
                    {[
                      { id: 'score',  label: '🏆 Top Score' },
                      { id: 'latest', label: '🕐 Latest' },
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

            {/* Top Picks special header */}
            {tabConfig?.topOnly && (
              <div className="mb-4 px-4 py-3 bg-[#d1ae4a]/15 border border-[#d1ae4a]/30 rounded-xl text-sm text-[#7a5c00] flex items-center gap-2">
                <Star size={16} className="text-[#d1ae4a]" />
                These are the top 3 approved articles by score. The pipeline will use these to create social media posts.
              </div>
            )}

            <div className="space-y-3">
              {articles.map((article, idx) => (
                <ArticleCard
                  key={article._id || idx}
                  article={article}
                  rank={tabConfig?.topOnly ? idx + 1 : null}
                  highlighted={!!highlightUrl && article.url === highlightUrl}
                  cardRef={highlightUrl && article.url === highlightUrl ? highlightRef : null}
                />
              ))}
            </div>

            {!tabConfig?.topOnly && (
              <Pagination
                page={page}
                pages={pages}
                total={total}
                perPage={PER_PAGE}
                onChange={handlePageChange}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
