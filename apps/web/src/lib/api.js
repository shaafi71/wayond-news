import axios from 'axios'

const API_URL = ''   // served via nginx proxy — all /api/... paths work on same origin

const api = axios.create({
  baseURL: API_URL,
  timeout: 300000,
  withCredentials: true,   // needed so refresh cookie is sent
  headers: { 'Content-Type': 'application/json' },
})

// ── Auth token injection ──────────────────────────────────────────────────────
// AuthContext stores the access token. We read it here via a shared ref
// so api.js doesn't need to import React context directly.
let _getAccessToken  = () => null
let _silentRefresh   = async () => null
let _onUnauthenticated = () => {}   // redirect to login

export function configureApiAuth({ getAccessToken, silentRefresh, onUnauthenticated }) {
  _getAccessToken    = getAccessToken
  _silentRefresh     = silentRefresh
  _onUnauthenticated = onUnauthenticated
}

// Request interceptor — attach Bearer token
api.interceptors.request.use((config) => {
  const token = _getAccessToken()
  if (token) config.headers['Authorization'] = `Bearer ${token}`
  return config
})

// Response interceptor — on 401, try refresh once then retry
let _isRefreshing     = false
let _refreshQueue     = []

const processQueue = (token) => {
  _refreshQueue.forEach(({ resolve, reject, config }) => {
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`
      resolve(api(config))
    } else {
      reject(new Error('Session expired'))
    }
  })
  _refreshQueue = []
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config
    const status   = error.response?.status

    // Skip auth endpoints to avoid infinite loops
    if (
      status !== 401 ||
      original._authRetried ||
      original.url?.includes('/api/auth/')
    ) {
      return Promise.reject(error)
    }

    if (_isRefreshing) {
      // Queue this request until refresh completes
      return new Promise((resolve, reject) => {
        _refreshQueue.push({ resolve, reject, config: original })
      })
    }

    original._authRetried = true
    _isRefreshing = true

    const newToken = await _silentRefresh()
    _isRefreshing = false

    if (newToken) {
      processQueue(newToken)
      original.headers['Authorization'] = `Bearer ${newToken}`
      return api(original)
    } else {
      processQueue(null)
      _onUnauthenticated()
      return Promise.reject(error)
    }
  }
)

// ── Image URL resolver ────────────────────────────────────────────────────────
export function resolveImageUrl(url) {
  if (!url) return null
  if (url.startsWith('http')) return url
  return `${API_URL}${url}`
}

// ── Dashboard endpoints ───────────────────────────────────────────────────────
export const getDashboardStats = () => api.get('/api/dashboard/stats')

export const getDashboardPosts = (params = {}) =>
  api.get('/api/dashboard/posts', { params })

export const getDashboardPost = (id) => api.get(`/api/dashboard/posts/${id}`)

export const updateDashboardPost = (id, data) =>
  api.patch(`/api/dashboard/posts/${id}`, data)

export const deleteDashboardPost = (id) =>
  api.delete(`/api/dashboard/posts/${id}`)

export const regenerateImage = (postId, data) =>
  api.post(`/api/dashboard/posts/${postId}/regenerate-image`, data)

export const regenerateCaption = (postId, data = {}) =>
  api.post(`/api/dashboard/posts/${postId}/regenerate-caption`, data)

export const regenerateHashtags = (postId, platform = 'instagram') =>
  api.post(`/api/dashboard/posts/${postId}/regenerate-hashtags`, null, {
    params: { platform },
  })

export const bulkApprove = (postIds) =>
  api.post('/api/dashboard/posts/bulk-approve', postIds)

export const bulkReject = (postIds) =>
  api.post('/api/dashboard/posts/bulk-reject', postIds)

export const bulkDelete = (postIds) =>
  api.post('/api/dashboard/posts/bulk-delete', postIds)

export const generateFromArticle = (data) =>
  api.post('/api/dashboard/generate-from-article', data)

// ── News Search endpoints ─────────────────────────────────────────────────────
export const searchNews = (keywords, maxResults = 10, daysBack = 30) =>
  api.post('/api/news/search', {
    keywords,
    max_results: maxResults,
    days_back: daysBack,
  })

export const getTrendingNews = (daysBack = 7, maxResults = 20, sortBy = 'score') =>
  api.get('/api/news/trending', {
    params: { days_back: daysBack, max_results: maxResults, sort_by: sortBy },
  })

export const getRealEstateNews = (daysBack = 7, maxResults = 20, sortBy = 'score') =>
  api.get('/api/news/real-estate', {
    params: { days_back: daysBack, max_results: maxResults, sort_by: sortBy },
  })

export const refetchNews = (daysBack = 7) =>
  api.post(`/api/news/refetch?days_back=${daysBack}`)

export const getNewsStatus = () =>
  api.get('/api/news/status')

export const getScoredArticles = (params) =>
  api.get('/api/news/scored', { params })

export const getScoredStats = () =>
  api.get('/api/news/scored/stats')

export const searchByLocation = (location, maxResults = 10) =>
  api.get('/api/news/search/location', {
    params: { location, max_results: maxResults },
  })

export const searchByDeveloper = (developer, maxResults = 10) =>
  api.get('/api/news/search/developer', {
    params: { developer, max_results: maxResults },
  })

// ── Newsgen (pipeline) endpoints ──────────────────────────────────────────────
export const runFullPipeline  = () => api.post('/api/newsgen/generate')
export const runQuickGenerate = () => api.post('/api/newsgen/run')
export const scoreAllPosts    = () => api.post('/api/newsgen/score')

// ── Posts CRUD endpoints ──────────────────────────────────────────────────────
export const getPosts   = (params = {}) => api.get('/api/posts/posts/', { params })
export const getPost    = (id)          => api.get(`/api/posts/posts/${id}`)
export const updatePost = (id, data)    => api.patch(`/api/posts/posts/${id}`, data)
export const approvePost = (id)         => api.post(`/api/posts/posts/${id}/approve`)
export const rejectPost  = (id)         => api.post(`/api/posts/posts/${id}/reject`)
export const deletePost  = (id)         => api.delete(`/api/posts/posts/${id}`)

// ── Template endpoints ────────────────────────────────────────────────────────
export const getTemplates = () => api.get('/api/templates')
export const getTemplate  = (id) => api.get(`/api/templates/${id}`)

export const rerenderHeadline = (postId, headline, backgroundFile = null) => {
  const fd = new FormData()
  fd.append('headline', headline)
  if (backgroundFile) fd.append('background_image', backgroundFile)
  return api.post(`/api/dashboard/posts/${postId}/rerender-headline`, fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

export const rerenderWithTemplate = (postId, templateId, headline = null) =>
  api.post(`/api/templates/${postId}/rerender`, {
    template_id: templateId,
    headline:    headline,
  })

export const uploadPostImageFile = (postId, file, opts = {}) => {
  const fd = new FormData()
  fd.append('image', file)
  if (opts.gold_words)        fd.append('gold_words', opts.gold_words)
  if (opts.green_words)       fd.append('green_words', opts.green_words)
  if (opts.headline_override) fd.append('headline_override', opts.headline_override)
  return api.post(`/api/posts/posts/${postId}/upload-image`, fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

export const usePostImageUrl = (postId, imageUrl, opts = {}) =>
  api.post(`/api/posts/posts/${postId}/regenerate`, {
    background_type:    'uploaded',
    uploaded_image_url: imageUrl,
    gold_words:         opts.gold_words || null,
    headline_override:  opts.headline_override || null,
  })

// ── Health ────────────────────────────────────────────────────────────────────
export const getHealth     = () => api.get('/health')
export const getNewsHealth = () => api.get('/api/news/health')

// ── Multi-platform / format endpoints ────────────────────────────────────────
export const getPostPlatforms   = (id)              => api.get(`/api/posts/posts/${id}/platforms`)
export const updatePostPlatform = (id, platform, data) => api.patch(`/api/posts/posts/${id}/platforms/${platform}`, data)
export const approvePlatform    = (id, platform)    => api.post(`/api/posts/posts/${id}/platforms/${platform}/approve`)
export const generatePlatforms  = (id)              => api.post(`/api/posts/posts/${id}/generate-platforms`)
export const generateStory      = (id)              => api.post(`/api/posts/posts/${id}/generate-story`)
export const generateCarousel   = (id, numSlides = null) =>
  api.post(`/api/posts/posts/${id}/generate-carousel`, null, {
    params: numSlides ? { num_slides: numSlides } : {},
  })
export const generateAllFormats = (id) => api.post(`/api/posts/posts/${id}/generate-all`)

// ── Publishing endpoints ──────────────────────────────────────────────────────
export const publishPostNow = (id, platforms) =>
  api.post(`/api/publishing/${id}/publish`, { platforms })

export const publishSinglePlatform = (id, platform, contentType) =>
  api.post(`/api/publishing/${id}/publish-single`, { platform, content_type: contentType })

export const schedulePost = (id, platforms, scheduledAt) =>
  api.post(`/api/publishing/${id}/schedule`, { platforms, scheduled_at: scheduledAt })

export const scheduleSinglePlatform = (id, platform, contentType, scheduledAt) =>
  api.post(`/api/publishing/${id}/schedule-single`, {
    platform, content_type: contentType, scheduled_at: scheduledAt,
  })

export const unschedulePost     = (id) => api.post(`/api/publishing/${id}/unschedule`)
export const getScheduledPosts  = ()   => api.get('/api/publishing/scheduled')
export const getLinkedInAuthUrl = ()   => api.get('/api/publishing/linkedin/auth-url')

// ── Auto Posts status ─────────────────────────────────────────────────────────
export const getAutoPostsStatus = () =>
  api.get('/api/dashboard/auto-posts/status')

export const approvePipelinePost = (id) =>
  api.post(`/api/dashboard/pipeline/${id}/approve-and-schedule`)

export const rejectPipelinePost = (id) =>
  api.patch(`/api/dashboard/posts/${id}`, { status: 'rejected' })

export const resetToDraft = (id) =>
  api.patch(`/api/dashboard/posts/${id}`, { status: 'draft' })

// ── Published posts ───────────────────────────────────────────────────────────
export const getPublishedPosts   = (limit = 150) => api.get('/api/published/posts', { params: { limit } })
export const getPostInsights     = (id)           => api.get(`/api/published/insights/${id}`)
export const deleteFromPlatform  = (id, platform, contentType = 'feed') =>
  api.delete(`/api/published/posts/${id}/platform/${platform}`, { params: { content_type: contentType } })
export const deletePublishedPost = (id) => api.delete(`/api/published/posts/${id}`)

export default api