import React, { useState } from 'react';
import { api } from '../api';

const styles = {
  form: {
    background: '#fff',
    padding: '20px',
    borderRadius: '8px',
    marginBottom: '20px',
    boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
  },
  textarea: {
    width: '100%',
    padding: '12px',
    border: '1px solid #ddd',
    borderRadius: '4px',
    fontSize: '14px',
    resize: 'vertical',
    minHeight: '80px',
    marginBottom: '10px'
  },
  button: {
    padding: '10px 20px',
    background: '#1a73e8',
    color: 'white',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '14px'
  },
  buttonDisabled: {
    background: '#ccc',
    cursor: 'not-allowed'
  }
};

function PostForm({ onPostCreated }) {
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() || submitting) return;

    setSubmitting(true);
    try {
      const newPost = await api.createPost(content);
      onPostCreated(newPost);
      setContent('');
    } catch (err) {
      console.error('Failed to create post:', err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form style={styles.form} onSubmit={handleSubmit}>
      <textarea
        style={styles.textarea}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="What's on your mind?"
        maxLength={1000}
      />
      <button
        type="submit"
        style={{
          ...styles.button,
          ...(submitting || !content.trim() ? styles.buttonDisabled : {})
        }}
        disabled={submitting || !content.trim()}
      >
        {submitting ? 'Posting...' : 'Post'}
      </button>
    </form>
  );
}

export default PostForm;
