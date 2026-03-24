import { useNavigate, useSearchParams } from 'react-router-dom';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search, Eye, Clock, CheckCircle, XCircle,
  AlertCircle, RefreshCw, Zap, Sparkles, Trash2,
  ChevronLeft, ChevronRight, BarChart2
} from 'lucide-react';
import PostEditModal from '../components/PostEditModal';
import CreatePostModal from '../components/CreatePostModal';
import {
  getDashboardPosts, getDashboardStats, updateDashboardPost,
  deleteDashboardPost, runQuickGenerate, resolveImageUrl,
} from '../lib/api';

export default function Posts() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightId   = searchParams.get('highlight') || '';
  const highlightRef  = useRef(null);
  const [posts, setPosts] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(searchParams.get('filter') || 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPost, setSelectedPost] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [pipelineStatus, setPipelineStatus] = useState(null); // null | 'running' | 'done' | 'error'
  const [pipelineMessage, setPipelineMessage] = useState('');
  const pollRef = useRef(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPosts, setTotalPosts] = useState(0);
  const POSTS_PER_PAGE = 12;
  const MAX_POSTS = 60;

  useEffect(() => {
    setCurrentPage(1);
    loadPosts(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  // Scroll to highlighted post after posts load
  useEffect(() => {
    if (highlightId && highlightRef.current) {
      setTimeout(() => {
        highlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 300);
    }
  }, [posts, highlightId]);

  const loadPosts = async (page = currentPage) => {
    try {
      setLoading(true);

      const params = {
        limit: POSTS_PER_PAGE,
        skip: (page - 1) * POSTS_PER_PAGE,
      };

      if (filter !== 'all') params.status = filter;

      const [postsRes, statsRes] = await Promise.all([
        getDashboardPosts(params),
        getDashboardStats(),
      ]);

      setPosts(postsRes.data.posts || []);

      // Backend should return `total`. If not, we fallback to current length.
      const total = Number(postsRes.data.total ?? (postsRes.data.posts?.length || 0));
      setTotalPosts(Math.min(total, MAX_POSTS));

      setStats(statsRes.data);
    } catch (error) {
      console.error('Failed to load posts:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    setPipelineStatus('running');
    setPipelineMessage('Starting pipeline...');

    // Snapshot current post count so we can detect new posts
    const postCountBefore = totalPosts;

    try {
      await runQuickGenerate(); // returns immediately (background task)
    } catch (error) {
      console.error('Generate failed:', error);
      setPipelineStatus('error');
      setPipelineMessage('Failed to start pipeline. Check server logs.');
      setGenerating(false);
      return;
    }

    // Poll every 5 seconds for up to 4 minutes
    let elapsed = 0;
    const MAX_WAIT = 480; // seconds
    const INTERVAL = 5;

    setPipelineMessage('Pipeline running — creating posts...');

    pollRef.current = setInterval(async () => {
      elapsed += INTERVAL;

      try {
        const [postsRes, statsRes] = await Promise.all([
          getDashboardPosts({ limit: POSTS_PER_PAGE, skip: 0, ...(filter !== 'all' ? { status: filter } : {}) }),
          getDashboardStats(),
        ]);

        const newTotal = Number(postsRes.data.total ?? postsRes.data.posts?.length ?? 0);
        const newPosts = postsRes.data.posts || [];

        // Check if new manual/pipeline posts appeared
        const hasNewPosts = newTotal > postCountBefore;

        if (hasNewPosts) {
          clearInterval(pollRef.current);
          setPosts(newPosts);
          setTotalPosts(Math.min(newTotal, MAX_POSTS));
          setStats(statsRes.data);
          setCurrentPage(1);
          setPipelineStatus('done');
          setPipelineMessage(`✅ ${newTotal - postCountBefore} new post(s) created successfully!`);
          setGenerating(false);
          // Auto-dismiss after 4 seconds
          setTimeout(() => setPipelineStatus(null), 4000);
          return;
        }

        // Update elapsed message
        const remaining = MAX_WAIT - elapsed;
        setPipelineMessage(
          elapsed < 30
            ? 'Scoring articles with AI...'
            : elapsed < 180
            ? 'Generating post images...'
            : `Almost done — saving posts... (${remaining}s remaining)`
        );

        if (elapsed >= MAX_WAIT) {
          clearInterval(pollRef.current);
          // Do a final refresh anyway
          setPosts(newPosts);
          setTotalPosts(Math.min(newTotal, MAX_POSTS));
          setStats(statsRes.data);
          setPipelineStatus('done');
          setPipelineMessage('Pipeline completed — check your posts.');
          setGenerating(false);
          setTimeout(() => setPipelineStatus(null), 4000);
        }
      } catch (err) {
        console.error('Poll failed:', err);
      }
    }, INTERVAL * 1000);
  };

  const handleApprove = async (e, postId) => {
    e.stopPropagation();
    try {
      await updateDashboardPost(postId, { status: 'approved' });
      loadPosts(currentPage);
    } catch (error) {
      console.error('Approve failed:', error);
    }
  };

  const handleReject = async (e, postId) => {
    e.stopPropagation();
    try {
      await updateDashboardPost(postId, { status: 'rejected' });
      loadPosts(currentPage);
    } catch (error) {
      console.error('Reject failed:', error);
    }
  };

  const handleDelete = async (e, postId) => {
    e.stopPropagation();
    if (!confirm('Delete this post?')) return;
    try {
      await deleteDashboardPost(postId);
      loadPosts(currentPage);
    } catch (error) {
      console.error('Delete failed:', error);
    }
  };

  // Client-side text search
  const filteredPosts = posts.filter((post) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (post.title || '').toLowerCase().includes(q) ||
      (post.caption || '').toLowerCase().includes(q) ||
      (post.source_name || '').toLowerCase().includes(q)
    );
  });

  const counts = stats || {};

  const statusBadge = (status) => {
    const map = {
      draft:     { bg: 'bg-yellow-100', text: 'text-yellow-700', Icon: Clock },
      approved:  { bg: 'bg-green-100',  text: 'text-green-700',  Icon: CheckCircle },
      rejected:  { bg: 'bg-red-100',    text: 'text-red-700',    Icon: XCircle },
      scheduled: { bg: 'bg-blue-100',   text: 'text-blue-700',   Icon: Clock },
      posted:    { bg: 'bg-purple-100', text: 'text-purple-700', Icon: CheckCircle },
    };
    const s = (status || 'draft').toLowerCase();
    const badge = map[s] || map.draft;
    const { Icon } = badge;
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${badge.bg} ${badge.text}`}>
        <Icon size={11} />
        {s.charAt(0).toUpperCase() + s.slice(1)}
      </span>
    );
  };

  const totalPages = Math.max(1, Math.ceil(totalPosts / POSTS_PER_PAGE));

  return (
    <div className="flex-1 flex flex-col overflow-hidden">

      {/* Pipeline running overlay */}
      {pipelineStatus && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center backdrop-blur-sm transition-all ${
          pipelineStatus === 'error' ? 'bg-black/40' : 'bg-black/50'
        }`}>
          <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-sm w-full mx-4 text-center">
            {pipelineStatus === 'running' && (
              <>
                <div className="w-16 h-16 rounded-full bg-[#004e41]/10 flex items-center justify-center mx-auto mb-4">
                  <RefreshCw size={32} className="text-[#004e41] animate-spin" />
                </div>
                <h2 className="text-lg font-bold text-gray-900 mb-2">Generating Posts</h2>
                <p className="text-sm text-gray-500 mb-4">{pipelineMessage}</p>
                <div className="w-full bg-gray-100 rounded-full h-1.5">
                  <div className="bg-[#004e41] h-1.5 rounded-full animate-pulse" style={{ width: '100%' }} />
                </div>
                <p className="text-xs text-gray-400 mt-3">This takes 2–3 minutes. Please wait...</p>
              </>
            )}
            {pipelineStatus === 'done' && (
              <>
                <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle size={32} className="text-green-600" />
                </div>
                <h2 className="text-lg font-bold text-gray-900 mb-2">Posts Created!</h2>
                <p className="text-sm text-gray-500">{pipelineMessage}</p>
              </>
            )}
            {pipelineStatus === 'error' && (
              <>
                <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
                  <XCircle size={32} className="text-red-500" />
                </div>
                <h2 className="text-lg font-bold text-gray-900 mb-2">Pipeline Failed</h2>
                <p className="text-sm text-gray-500 mb-4">{pipelineMessage}</p>
                <button
                  onClick={() => setPipelineStatus(null)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium"
                >
                  Dismiss
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-5 shrink-0">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Posts</h1>
            <p className="text-sm text-gray-500 mt-0.5">Create, review and manage your social media posts</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => loadPosts(currentPage)}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 rounded-xl text-sm font-medium shadow-sm transition"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>

            <button
              onClick={handleQuickGenerate}
              disabled={generating}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#004e41] hover:bg-[#006b5a] disabled:bg-[#004e41]/60 text-white rounded-xl text-sm font-semibold shadow-lg transition"
            >
              {generating ? (
                <><RefreshCw size={18} className="animate-spin" /> Running Pipeline...</>
              ) : (
                <><Zap size={18} /> Quick Generate</>
              )}
            </button>

            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#d1ae4a] hover:bg-[#c9a43e] text-[#003832] rounded-xl text-sm font-semibold shadow-lg transition"
            >
              <Sparkles size={18} />
              Create from Article
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Search posts..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#004e41]/40 transition"
            />
          </div>

          {/* ✅ Removed "approved" tab */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {['all', 'draft', 'scheduled', 'posted', 'rejected'].map((status) => (
              <button
                key={status}
                onClick={() => setFilter(status)}
                className={`px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition ${
                  filter === status
                    ? 'bg-[#004e41] text-white shadow-md'
                    : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
                }`}
              >
                {status.charAt(0).toUpperCase() + status.slice(1)}
                {counts[status] > 0 && (
                  <span className={`ml-2 px-1.5 py-0.5 rounded-full text-[10px] ${
                    filter === status ? 'bg-white/20' : 'bg-gray-100'
                  }`}>
                    {counts[status]}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Posts grid */}
      <div className="flex-1 overflow-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <RefreshCw className="w-12 h-12 text-[#004e41] animate-spin mx-auto mb-3" />
              <p className="text-sm text-gray-600">Loading posts...</p>
            </div>
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-dashed border-gray-300 p-16 text-center">
            <AlertCircle className="mx-auto text-gray-300 mb-4" size={48} />
            <h2 className="text-xl font-bold text-gray-900 mb-2">No posts found</h2>
            <p className="text-gray-500 mb-6">
              {filter === 'all' ? 'Run the pipeline or create a post from an article' : `No ${filter} posts yet`}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#d1ae4a] text-[#003832] rounded-xl font-semibold shadow-lg"
              >
                <Sparkles size={18} /> Create from Article
              </button>
              <button
                onClick={handleQuickGenerate}
                disabled={generating}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#004e41] text-white rounded-xl font-semibold shadow-lg"
              >
                <Zap size={18} /> Quick Generate
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredPosts.map((post) => {
              const imageUrl = resolveImageUrl(post.image_url);
              return (
                <div
                  key={post._id}
                  ref={post._id === highlightId ? highlightRef : null}
                  className={`group bg-white rounded-2xl border overflow-hidden hover:shadow-xl transition-all duration-300 cursor-pointer ${post._id === highlightId ? 'border-[#004e41] ring-2 ring-[#004e41]/30' : 'border-gray-200'}`}
                  onClick={() => setSelectedPost(post)}
                >
                  {/* Image */}
                  <div className="aspect-[4/5] bg-gray-100 relative overflow-hidden">
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        alt={post.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        onError={(e) => { e.target.style.display = 'none'; }}
                      />
                    ) : (
                      <div
                        className="w-full h-full flex flex-col items-center justify-center"
                        style={{ background: 'linear-gradient(135deg, #004e41 0%, #d1ae4a 100%)' }}
                      >
                        <span className="text-white text-4xl mb-1">🏠</span>
                        <span className="text-white/60 text-xs">No image</span>
                      </div>
                    )}

                    {/* Status badge */}
                    <div className="absolute top-2.5 right-2.5">{statusBadge(post.status)}</div>

                    <div className="absolute top-2.5 left-2.5 flex gap-1">
                      {post.post_type === 'complete' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#004e41] text-white">
                          ✨ Complete
                        </span>
                      )}
                      {post.manually_created ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500 text-white">
                          ✏️ Manual
                        </span>
                      ) : post.pipeline_run_id ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                          🤖 Auto
                        </span>
                      ) : null}
                    </div>

                    {/* Hover overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                      <div className="absolute bottom-3 left-3 right-3">
                        <button className="w-full px-4 py-2 bg-white text-gray-900 rounded-xl text-sm font-medium shadow-xl flex items-center justify-center gap-2">
                          <Eye size={16} /> View & Edit
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Content */}
                  <div className="p-4">
                    <h3 className="text-sm font-bold text-gray-900 line-clamp-2 leading-snug mb-2 min-h-[2.5rem]">
                      {post.headline || post.title || 'Untitled'}
                    </h3>

                    {post.caption && (
                      <p className="text-xs text-gray-500 line-clamp-2 mb-2">{post.caption}</p>
                    )}

                    {post.hashtags?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-2">
                        {post.hashtags.slice(0, 3).map((tag, i) => (
                          <span key={i} className="text-[10px] text-[#004e41] bg-[#004e41]/5 px-1.5 py-0.5 rounded">
                            #{tag}
                          </span>
                        ))}
                        {post.hashtags.length > 3 && (
                          <span className="text-[10px] text-gray-400">+{post.hashtags.length - 3}</span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs text-gray-400 pt-1 border-t border-gray-100">
                      <span>{post.source_name || 'N/A'}</span>
                      <span>
                        {post.relevance_score != null
                          ? `Score: ${post.relevance_score}`
                          : post.confidence_score != null
                          ? `Conf: ${post.confidence_score}`
                          : ''}
                      </span>
                    </div>

                    {/* Published posts — link to insights page */}
                    {post.status === 'posted' && (
                      <div className="mt-3">
                        <button
                          onClick={(e) => { e.stopPropagation(); navigate(`/published?highlight=${post._id}`); }}
                          className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-[11px] font-bold border-2 transition hover:shadow-sm"
                          style={{ borderColor: '#004e41', color: '#004e41', background: '#004e4108' }}
                        >
                          <BarChart2 size={11} /> View Insights & Controls
                        </button>
                      </div>
                    )}

                    {/* Quick actions */}
                    {post.status === 'draft' && (
                      <div className="flex gap-2 mt-3">
                        <button
                          onClick={(e) => handleApprove(e, post._id)}
                          className="flex-1 text-xs py-1.5 bg-green-500 text-white rounded-lg font-medium hover:bg-green-600 transition"
                        >
                          ✓ Approve
                        </button>
                        <button
                          onClick={(e) => handleReject(e, post._id)}
                          className="flex-1 text-xs py-1.5 bg-red-500 text-white rounded-lg font-medium hover:bg-red-600 transition"
                        >
                          ✗ Reject
                        </button>
                        <button
                          onClick={(e) => handleDelete(e, post._id)}
                          className="px-2.5 text-xs py-1.5 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 transition"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination */}
      {!loading && totalPosts > POSTS_PER_PAGE && (
        <div className="flex items-center justify-between px-6 py-4 bg-white border-t border-gray-200 shrink-0">
          <p className="text-sm text-gray-500">
            Showing {Math.min((currentPage - 1) * POSTS_PER_PAGE + 1, totalPosts)}–{Math.min(currentPage * POSTS_PER_PAGE, totalPosts)} of {totalPosts} posts (last 60)
          </p>

          <div className="flex items-center gap-1">
            {/* Prev */}
            <button
              onClick={() => { const p = currentPage - 1; setCurrentPage(p); loadPosts(p); }}
              disabled={currentPage === 1}
              className="p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition"
            >
              <ChevronLeft size={16} />
            </button>

            {/* Page numbers */}
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 2)
              .reduce((acc, p, idx, arr) => {
                if (idx > 0 && p - arr[idx - 1] > 1) acc.push('...');
                acc.push(p);
                return acc;
              }, [])
              .map((p, idx) =>
                p === '...' ? (
                  <span key={`ellipsis-${idx}`} className="px-2 text-gray-400 text-sm">…</span>
                ) : (
                  <button
                    key={p}
                    onClick={() => { setCurrentPage(p); loadPosts(p); }}
                    className={`min-w-[36px] h-9 rounded-lg text-sm font-medium transition border ${
                      currentPage === p
                        ? 'bg-[#004e41] text-white border-[#004e41]'
                        : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {p}
                  </button>
                )
              )
            }

            {/* Next */}
            <button
              onClick={() => { const p = currentPage + 1; setCurrentPage(p); loadPosts(p); }}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      {selectedPost && (
        <PostEditModal
          post={selectedPost}
          onClose={() => setSelectedPost(null)}
          onSave={() => {
            setSelectedPost(null);
            loadPosts(currentPage);
          }}
        />
      )}

      {showCreateModal && (
        <CreatePostModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            loadPosts(1);
          }}
        />
      )}
    </div>
  );
}