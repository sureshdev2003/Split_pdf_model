import axios from 'axios';

const api = axios.create({ baseURL: '/api/pdf', timeout: 120000 });

const downloadBlob = (data, filename) => {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const pdfApi = {
  split: (file, ranges) => {
    const fd = new FormData(); fd.append('pdf', file); fd.append('ranges', ranges);
    return api.post('/split', fd, { responseType: 'blob' });
  },

  merge: (files, order) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('pdfs', f));
    if (order) fd.append('order', JSON.stringify(order));
    return api.post('/merge', fd, { responseType: 'blob' });
  },

  compress: (file) => {
    const fd = new FormData(); fd.append('pdf', file);
    return api.post('/compress', fd, { responseType: 'blob' });
  },

  rotate: (file, angle, pages = 'all') => {
    const fd = new FormData(); fd.append('pdf', file);
    fd.append('angle', angle); fd.append('pages', pages);
    return api.post('/rotate', fd, { responseType: 'blob' });
  },

  extract: (file, pages) => {
    const fd = new FormData(); fd.append('pdf', file); fd.append('pages', pages);
    return api.post('/extract', fd, { responseType: 'blob' });
  },

  deletePages: (file, pages) => {
    const fd = new FormData(); fd.append('pdf', file); fd.append('pages', pages);
    return api.post('/delete-pages', fd, { responseType: 'blob' });
  },

  reorder: (file, order) => {
    const fd = new FormData(); fd.append('pdf', file); fd.append('order', JSON.stringify(order));
    return api.post('/reorder', fd, { responseType: 'blob' });
  },

  toImages: (file) => {
    const fd = new FormData(); fd.append('pdf', file);
    return api.post('/to-images', fd, { responseType: 'blob' });
  },
};

export { downloadBlob };
export default api;
