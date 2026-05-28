import React from 'react';
import Post from './Post';

const styles = {
  empty: {
    textAlign: 'center',
    padding: '40px',
    color: '#666',
    background: '#fff',
    borderRadius: '8px'
  }
};

function PostList({ posts, user, onPostUpdated }) {
  if (posts.length === 0) {
    return (
      <div style={styles.empty}>
        No posts yet. Be the first to post!
      </div>
    );
  }

  return (
    <div>
      {posts.map(post => (
        <Post
          key={post.id}
          post={post}
          user={user}
          onPostUpdated={onPostUpdated}
        />
      ))}
    </div>
  );
}

export default PostList;
