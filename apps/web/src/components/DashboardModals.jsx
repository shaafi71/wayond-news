/**
 * DASHBOARD MODALS — PostEditModal + CreatePostModal
 */

import React, { useState } from 'react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function resolveImageUrl(url) {
  if (!url) return null;
  if (url.startsWith('http')) return url;
  return `${API_URL}${url}`;
}


export function PostEditModal({ post, onClose, onSave }) {
  const [caption, setCaption] = useState(post.caption || '');
  const [hashtags, setHashtags] = useState(post.hashtags?.join(' ') || '');
  const [status, setStatus] = useState(post.status);
  const [showImageGen, setShowImageGen] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const [imageStyle, setImageStyle] = useState('luxury');
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [currentImageUrl, setCurrentImageUrl] = useState(post.image_url);

  const handleSave = async () => {
    setSaving(true);
    try {
      const hashtagArray = hashtags
        .split(/[\s,]+/)
        .map(tag => tag.replace('#', '').trim())
        .filter(tag => tag.length > 0);

      await axios.patch(`${API_URL}/api/dashboard/posts/${post._id}`, {
        caption,
        hashtags: hashtagArray,
        status
      });

      onSave();
    } catch (error) {
      console.error('Failed to save post:', error);
      alert('Failed to save changes');
    }
    setSaving(false);
  };

  const handleRegenerateCaption = async () => {
    setRegenerating(true);
    try {
      const res = await axios.post(`${API_URL}/api/dashboard/posts/${post._id}/regenerate-caption`, {
        include_stats: true,
        include_cta: true
      });
      setCaption(res.data.caption);
    } catch (error) {
      console.error('Failed to regenerate caption:', error);
      alert('Failed to regenerate caption');
    }
    setRegenerating(false);
  };

  const handleRegenerateHashtags = async () => {
    setRegenerating(true);
    try {
      const res = await axios.post(`${API_URL}/api/dashboard/posts/${post._id}/regenerate-hashtags`);
      setHashtags(res.data.hashtags.join(' '));
    } catch (error) {
      console.error('Failed to regenerate hashtags:', error);
      alert('Failed to regenerate hashtags');
    }
    setRegenerating(false);
  };

  const handleRegenerateImage = async () => {
    if (!customPrompt.trim()) {
      alert('Please enter a custom prompt for the image');
      return;
    }

    setRegenerating(true);
    try {
      const res = await axios.post(`${API_URL}/api/dashboard/posts/${post._id}/regenerate-image`, {
        post_id: post._id,
        custom_prompt: customPrompt,
        style: imageStyle,
        platform: 'instagram_square'
      });
      // Update displayed image with new URL from response
      if (res.data?.image_url) {
        setCurrentImageUrl(res.data.image_url);
      }
      alert('Image regenerated successfully!');
    } catch (error) {
      console.error('Failed to regenerate image:', error);
      alert('Failed to regenerate image');
    }
    setRegenerating(false);
  };

  const imageUrl = resolveImageUrl(currentImageUrl);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">Edit Post</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">✕</button>
        </div>

        <div className="p-6">
          {/* Image Section */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Post Image
            </label>
            <div className="flex gap-4">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt="Post"
                  className="w-64 h-64 object-cover rounded-lg"
                  onError={(e) => {
                    e.target.src = '';
                    e.target.style.display = 'none';
                    e.target.nextSibling && (e.target.nextSibling.style.display = 'flex');
                  }}
                />
              ) : (
                <div
                  className="w-64 h-64 rounded-lg flex items-center justify-center"
                  style={{ background: 'linear-gradient(135deg, #004e41, #d1ae4a)' }}
                >
                  <span className="text-white text-lg">No image</span>
                </div>
              )}
              <div className="flex-1">
                <button
                  onClick={() => setShowImageGen(!showImageGen)}
                  className="w-full bg-[#d1ae4a] text-[#004e41] py-2 px-4 rounded-lg font-medium hover:bg-[#e0bd5a] transition mb-2"
                >
                  🎨 Regenerate Image
                </button>
                
                {showImageGen && (
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Custom Image Prompt
                    </label>
                    <textarea
                      value={customPrompt}
                      onChange={(e) => setCustomPrompt(e.target.value)}
                      placeholder="E.g., Modern luxury villa in Dubai Marina with waterfront view, golden hour lighting, 8k quality"
                      className="w-full border rounded-lg p-3 mb-3 h-24 resize-none"
                    />
                    
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Style
                    </label>
                    <select
                      value={imageStyle}
                      onChange={(e) => setImageStyle(e.target.value)}
                      className="w-full border rounded-lg p-2 mb-3"
                    >
                      <option value="luxury">Luxury</option>
                      <option value="modern">Modern</option>
                      <option value="minimal">Minimal</option>
                      <option value="editorial">Editorial</option>
                    </select>
                    
                    <button
                      onClick={handleRegenerateImage}
                      disabled={regenerating}
                      className="w-full bg-[#004e41] text-white py-2 px-4 rounded-lg font-medium hover:bg-[#006b5a] transition disabled:opacity-50"
                    >
                      {regenerating ? 'Generating...' : '✨ Generate New Image'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Caption Section */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-gray-700">
                Caption
              </label>
              <button
                onClick={handleRegenerateCaption}
                disabled={regenerating}
                className="text-sm text-[#004e41] hover:underline disabled:opacity-50"
              >
                🔄 Regenerate
              </button>
            </div>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full border rounded-lg p-3 h-40 resize-none"
              placeholder="Write your caption here..."
            />
            <div className="text-sm text-gray-500 mt-1">
              {caption.length} characters
            </div>
          </div>

          {/* Hashtags Section */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-gray-700">
                Hashtags
              </label>
              <button
                onClick={handleRegenerateHashtags}
                disabled={regenerating}
                className="text-sm text-[#004e41] hover:underline disabled:opacity-50"
              >
                🔄 Regenerate
              </button>
            </div>
            <textarea
              value={hashtags}
              onChange={(e) => setHashtags(e.target.value)}
              className="w-full border rounded-lg p-3 h-24 resize-none"
              placeholder="DubaiRealEstate LuxuryProperty..."
            />
            <div className="text-sm text-gray-500 mt-1">
              {hashtags.split(/[\s,]+/).filter(t => t.trim()).length} hashtags
            </div>
          </div>

          {/* Status Section */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full border rounded-lg p-2"
            >
              <option value="draft">Draft</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="scheduled">Scheduled</option>
              <option value="posted">Posted</option>
            </select>
          </div>

          {/* Meta Info — uses actual DB field names */}
          <div className="mb-6 p-4 bg-gray-50 rounded-lg">
            <h3 className="font-medium text-gray-900 mb-2">Source Article</h3>
            <div className="text-sm text-gray-600 space-y-1">
              <div><strong>Title:</strong> {post.title || 'N/A'}</div>
              <div><strong>Source:</strong> {post.source_name || 'N/A'}</div>
              <div><strong>Confidence:</strong> {post.confidence_score != null ? `${post.confidence_score}/100` : 'N/A'}</div>
              <div><strong>Relevance:</strong> {post.relevance_score != null ? `${post.relevance_score}/100` : 'N/A'}</div>
              <div><strong>Type:</strong> {post.post_type || 'basic'}</div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 border border-gray-300 text-gray-700 py-3 px-4 rounded-lg font-medium hover:bg-gray-50 transition"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex-1 bg-[#004e41] text-white py-3 px-4 rounded-lg font-medium hover:bg-[#006b5a] transition disabled:opacity-50"
            >
              {saving ? 'Saving...' : '💾 Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


export function CreatePostModal({ onClose, onSave }) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [source, setSource] = useState('Manual');
  const [platform, setPlatform] = useState('instagram');
  const [generateImage, setGenerateImage] = useState(true);
  const [customPrompt, setCustomPrompt] = useState('');
  const [creating, setCreating] = useState(false);

  const handleCreate = async () => {
    if (!title.trim()) {
      alert('Please enter a title');
      return;
    }

    setCreating(true);
    try {
      await axios.post(`${API_URL}/api/dashboard/generate-from-article`, {
        title,
        content,
        source,
        platform,
        generate_image: generateImage,
        custom_image_prompt: customPrompt || null
      });

      alert('Post created successfully!');
      onSave();
    } catch (error) {
      console.error('Failed to create post:', error);
      alert('Failed to create post');
    }
    setCreating(false);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">Create New Post</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">✕</button>
        </div>

        <div className="p-6">
          <p className="text-gray-600 mb-6">
            Create a post from a news article or custom content you found manually
          </p>

          {/* Title */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Article Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="E.g., Emaar launches luxury villa project in Dubai Marina"
              className="w-full border rounded-lg p-3"
            />
          </div>

          {/* Content */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Article Content
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste the article content here..."
              className="w-full border rounded-lg p-3 h-32 resize-none"
            />
          </div>

          {/* Source */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Source
            </label>
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="E.g., Gulf News, Manual, etc."
              className="w-full border rounded-lg p-3"
            />
          </div>

          {/* Platform */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Platform
            </label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="w-full border rounded-lg p-2"
            >
              <option value="instagram">Instagram</option>
              <option value="twitter">Twitter/X</option>
            </select>
          </div>

          {/* Image Generation */}
          <div className="mb-4">
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={generateImage}
                onChange={(e) => setGenerateImage(e.target.checked)}
                className="mr-2"
              />
              <span className="text-sm font-medium text-gray-700">
                Generate AI Image
              </span>
            </label>
          </div>

          {/* Custom Image Prompt */}
          {generateImage && (
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Custom Image Prompt (Optional)
              </label>
              <textarea
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="Leave empty to auto-generate from article, or provide custom prompt..."
                className="w-full border rounded-lg p-3 h-24 resize-none"
              />
              <p className="text-xs text-gray-500 mt-1">
                Example: "Modern luxury apartment in Downtown Dubai with Burj Khalifa view, sunset lighting, professional real estate photography"
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 border border-gray-300 text-gray-700 py-3 px-4 rounded-lg font-medium hover:bg-gray-50 transition"
            >
              Cancel
            </button>
            <button
              onClick={handleCreate}
              disabled={creating}
              className="flex-1 bg-[#004e41] text-white py-3 px-4 rounded-lg font-medium hover:bg-[#006b5a] transition disabled:opacity-50"
            >
              {creating ? 'Creating...' : '✨ Create Post'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
