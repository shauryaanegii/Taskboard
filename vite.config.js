import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' lets the same build work on Vercel, Netlify, Cloudflare Pages and GitHub Pages.
export default defineConfig({ base: './', plugins: [react()] });
