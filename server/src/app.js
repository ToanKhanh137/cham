import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import routes from './routes/index.js';
import { notFoundHandler, errorHandler } from './middlewares/error.js';

// không cần CORS: dev thì Vite proxy, chạy thật thì Nginx, đều cùng origin
export function createApp() {
  const app = express();

  // đứng sau Nginx, không bật thì rate limit thấy mọi người chung 1 IP
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet());
  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());

  app.use('/api', routes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
