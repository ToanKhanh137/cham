import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const SERVER = 'http://localhost:4000';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // cho điện thoại cùng Wi-Fi vào thử
    // proxy sang server để trình duyệt chỉ thấy 1 origin giống lúc chạy thật
    proxy: {
      '/api': SERVER,
      '/socket.io': { target: SERVER, ws: true },
    },
  },
});
