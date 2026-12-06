import axios from 'axios';

// access token chỉ giữ trong bộ nhớ, F5 là mất -> AuthContext gọi /auth/refresh lấy lại
let accessToken = null;
let onSessionLost = () => {};

export function setAccessToken(token) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

export function setSessionLostHandler(handler) {
  onSessionLost = handler;
}

const http = axios.create({ baseURL: '/api', timeout: 15000 });

http.interceptors.request.use((config) => {
  if (accessToken && !config.url.startsWith('/auth/')) {
    config.headers.Authorization = 'Bearer ' + accessToken;
  }
  return config;
});

// nhiều request dính 401 cùng lúc thì chỉ gọi refresh 1 lần
let refreshing = null;

export function refreshSession() {
  if (!refreshing) {
    refreshing = axios
      .post('/api/auth/refresh')
      .then((res) => {
        accessToken = res.data.accessToken;
        return res.data;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

http.interceptors.response.use(
  (res) => res,
  async (error) => {
    const { config, response } = error;
    const expired = response && response.status === 401 && accessToken && !config.retried;
    if (!expired || config.url.startsWith('/auth/')) throw error;

    config.retried = true;
    try {
      await refreshSession();
    } catch {
      accessToken = null;
      onSessionLost();
      delete config.headers.Authorization;
    }
    return http(config);
  }
);

export function errorMessage(error) {
  if (error.response && error.response.data && error.response.data.message) {
    return error.response.data.message;
  }
  if (error.code === 'ECONNABORTED') return 'Máy chủ phản hồi quá lâu, thử lại nhé';
  if (!error.response) return 'Không kết nối được tới máy chủ';
  return 'Có lỗi xảy ra, thử lại nhé';
}

export default http;
