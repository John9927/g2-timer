import { defineConfig } from 'vite';
import widgetHandler from './server/widget.js';

export default defineConfig({
  base: './',
  server: {
    host: true,
    port: 5173,
  },
  plugins: [{
    name: 'local-widget-api',
    configureServer(server) {
      server.middlewares.use('/api/widget', widgetHandler);
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/widget', widgetHandler);
    },
  }],
});
