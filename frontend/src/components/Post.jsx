import React, { useState } from 'react';
import { api } from '../api';

const styles = {
  post: {
    background: '#fff',
    padding: '20px',
    borderRadius: '8px',
    marginBottom: '15px',
    boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    marginBottom: '10px'
  },
  author: {
    fontWeight: 'bold',
    color: '#333'
  },
  date: {
    color: '#888',
    fontSize: '12px'
  },
  content: {
    marginBottom: '15px',
    whiteSpace: 'pre-wrap'
  },
  stats: {
    display: 'flex',
    gap: '20px',
    marginBottom: '10px',
    color: '#666',
    fontSize: '14px'
  },
  actions: {
    display: 'flex',
    gap: '10px',
    paddingTop: '10px',
    borderTop: '1px solid #eee'
  },
  button: {
    padding: '8px 16px',
    background: '#f5f5f5',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '14px'
  },
  likedButton: {
    background: '#e3f2fd',
    color: '#1a73e8'
  },
  deleteButton: {
    background: '#ffebee',
    color: '#c62828'
  },
  commentSection: {
    marginTop: '15px',
    paddingTop: '15px',
    borderTop: '1px solid #eee'
  },
  comment: {
    background: '#f9f9f9',
    padding: '10px',
    borderRadius: '4px',
    marginBottom: '10px'
  },
  commentAuthor: {
    fontWeight: 'bold',
    fontSize: '13px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  deleteCommentBtn: {
    background: 'none',
    border: 'none',
    color: '#c62828',
    cursor: 'pointer',
    fontSize: '12px',
    padding: '2px 6px'
  },
  commentContent: {
    fontSize: '14px',
    marginTop: '5px'
  },
  commentForm: {
    display: 'flex',
    gap: '10px',
    marginTop: '10px'
  },
  commentInput: {
    flex: 1,
    padding: '8px',
    border: '1px solid #ddd',
    borderRadius: '4px',
    fontSize: '14px'
  }
};

function Post({ post, user, onPostUpdated, onPostDeleted }) {
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [viewed, setViewed] = useState(false);

  const isLiked = post.likes?.some(like => like.userId === user.id);
  const canDelete = user.role === 'admin' || post.author?.id === user.id;

  const handleView = async () => {
    if (viewed) return;
    try {
      const updatedPost = await api.getPost(post.id);
      setViewed(true);
      onPostUpdated({
        ...post,
        views: updatedPost.views
      });
    } catch (err) {
      console.error('Failed to track view:', err);
    }
  };

  const handleLike = async () => {
    try {
      const result = await api.likePost(post.id);
      onPostUpdated({
        ...post,
        likesCount: result.likesCount,
        likes: result.liked
          ? [...(post.likes || []), { userId: user.id }]
          : (post.likes || []).filter(l => l.userId !== user.id)
      });
    } catch (err) {
      console.error('Failed to like post:', err);
    }
  };

  const handleComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || submitting) return;

    setSubmitting(true);
    try {
      const newComment = await api.addComment(post.id, commentText);
      onPostUpdated({
        ...post,
        comments: [...(post.comments || []), newComment]
      });
      setCommentText('');
    } catch (err) {
      console.error('Failed to add comment:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to delete this post?')) return;
    try {
      await api.deletePost(post.id);
      onPostDeleted(post.id);
    } catch (err) {
      console.error('Failed to delete post:', err);
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!window.confirm('Delete this comment?')) return;
    try {
      await api.deleteComment(post.id, commentId);
      onPostUpdated({
        ...post,
        comments: post.comments.filter(c => c.id !== commentId)
      });
    } catch (err) {
      console.error('Failed to delete comment:', err);
    }
  };

  const canDeleteComment = (comment) => {
    return user.role === 'admin' || comment.author?.id === user.id;
  };

  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div style={styles.post}>
      <div style={styles.header}>
        <span style={styles.author}>{post.author?.name || 'Unknown'}</span>
        <span style={styles.date}>{formatDate(post.createdAt)}</span>
      </div>

      <div style={{...styles.content, cursor: 'pointer'}} onClick={handleView}>{post.content}</div>

      <div style={styles.stats}>
        <span>{post.likesCount || 0} likes</span>
        <span>{post.comments?.length || 0} comments</span>
        <span>{post.views || 0} views</span>
      </div>

      <div style={styles.actions}>
        <button
          style={{ ...styles.button, ...(isLiked ? styles.likedButton : {}) }}
          onClick={handleLike}
        >
          {isLiked ? 'Liked' : 'Like'}
        </button>
        <button
          style={styles.button}
          onClick={() => setShowComments(!showComments)}
        >
          {showComments ? 'Hide Comments' : 'Comments'}
        </button>
        {canDelete && (
          <button
            style={{ ...styles.button, ...styles.deleteButton }}
            onClick={handleDelete}
          >
            Delete
          </button>
        )}
      </div>

      {showComments && (
        <div style={styles.commentSection}>
          {post.comments?.map(comment => (
            <div key={comment.id} style={styles.comment}>
              <div style={styles.commentAuthor}>
                <span>{comment.author?.name || 'Unknown'}</span>
                {canDeleteComment(comment) && (
                  <button
                    style={styles.deleteCommentBtn}
                    onClick={() => handleDeleteComment(comment.id)}
                  >
                    Delete
                  </button>
                )}
              </div>
              <div style={styles.commentContent}>{comment.content}</div>
            </div>
          ))}

          <form style={styles.commentForm} onSubmit={handleComment}>
            <input
              type="text"
              style={styles.commentInput}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a comment..."
              maxLength={500}
            />
            <button
              type="submit"
              style={styles.button}
              disabled={submitting || !commentText.trim()}
            >
              {submitting ? '...' : 'Send'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default Post;
