import axios from "axios";

// Express backend base URL
const api = axios.create({ baseURL: "http://localhost:4000/api" });

// Attach JWT to every request if present
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("nutricare_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// On 401, clear token so the app redirects to login
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("nutricare_token");
      localStorage.removeItem("nutricare_user");
      if (window.location.pathname !== "/login") window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);

export default api;
