// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages serves project sites under the repository name.
const repository = process.env.GITHUB_REPOSITORY?.split('/')[1];
const isProjectPages = process.env.GITHUB_ACTIONS === 'true'
  && repository
  && !repository.endsWith('.github.io');

export default defineConfig({
  base: isProjectPages ? `/${repository}` : '/',
});
