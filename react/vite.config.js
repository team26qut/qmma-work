import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export default defineConfig({
    plugins: [react()],
    base: '/',
    root: __dirname, // because index.html is in this folder
    build: {
        outDir: resolve(__dirname, '../public/react-mini'),
        emptyOutDir: true,
        rollupOptions: {
            input: resolve(__dirname, 'index.html'), // points to the actual file
        },
    },
    server: {
        proxy: {
            '/api': {
                target: 'http://localhost:5001',
                changeOrigin: true,
            },
        },
    },
});