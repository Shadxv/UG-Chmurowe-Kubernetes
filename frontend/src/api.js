const API_BASE = '/api';

export const api = {
  async getUser() {
    const res = await fetch(`${API_BASE}/auth/me`, { credentials: 'include' });
    if (res.status === 401) return null;
    return res.json();
  },

  async getPosts() {
    const res = await fetch(`${API_BASE}/posts`, { credentials: 'include' });
    return res.json();
  },

  async getPost(id) {
    const res = await fetch(`${API_BASE}/posts/${id}`, { credentials: 'include' });
    return res.json();
  },

  async createPost(content) {
    const res = await fetch(`${API_BASE}/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ content })
    });
    return res.json();
  },

  async likePost(id) {
    const res = await fetch(`${API_BASE}/posts/${id}/like`, {
      method: 'POST',
      credentials: 'include'
    });
    return res.json();
  },

  async addComment(postId, content) {
    const res = await fetch(`${API_BASE}/posts/${postId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ content })
    });
    return res.json();
  },

  async logout() {
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      credentials: 'include'
    });
  },

  async deletePost(id) {
    const res = await fetch(`${API_BASE}/posts/${id}`, {
      method: 'DELETE',
      credentials: 'include'
    });
    return res.json();
  },

  async deleteComment(postId, commentId) {
    const res = await fetch(`${API_BASE}/posts/${postId}/comments/${commentId}`, {
      method: 'DELETE',
      credentials: 'include'
    });
    return res.json();
  },

  async getUsers() {
    const res = await fetch(`${API_BASE}/admin/users`, { credentials: 'include' });
    if (!res.ok) throw new Error('Forbidden');
    return res.json();
  },

  async updateUserRole(userId, role) {
    const res = await fetch(`${API_BASE}/admin/users/${userId}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ role })
    });
    if (!res.ok) throw new Error('Forbidden');
    return res.json();
  }
};
