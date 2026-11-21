import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom']
  },
  server: {
    port: 5173,
    host: true,
    watch: {
      // Algunos editores guardan los ficheros con un directorio temporal oculto; el watcher de Vite
      // lo intenta vigilar y revienta con EBUSY en Windows.
      ignored: ['**/.*.tmpdir/**', '**/dist/**']
    }
  }
});
